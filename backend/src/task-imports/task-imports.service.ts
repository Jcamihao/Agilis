import { BadRequestException, ConflictException, Injectable, UnsupportedMediaTypeException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { memberCompanyIds } from '../common/company-scope';
import { parseCsv } from './csv.util';
import * as ExcelJS from 'exceljs';
import { randomUUID } from 'crypto';

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;   // D9
export const IMPORT_MAX_ROWS = 1000;               // D9

const HEADERS: Record<string, string> = {
  'título': 'title', 'titulo': 'title',
  'descrição': 'description', 'descricao': 'description',
  'status': 'status',
  'prioridade': 'priority',
  'prazo': 'dueDate', 'vencimento': 'dueDate', 'data': 'dueDate',
  'responsável': 'assigneeEmail', 'responsavel': 'assigneeEmail', 'email': 'assigneeEmail', 'e-mail': 'assigneeEmail',
};

const STATUS_BY_LABEL: Record<string, string> = {
  backlog: 'BACKLOG',
  'em dev': 'IN_PROGRESS', in_progress: 'IN_PROGRESS',
  testes: 'TESTING', testing: 'TESTING',
  validação: 'IN_REVIEW', validacao: 'IN_REVIEW', in_review: 'IN_REVIEW',
  finalizado: 'DONE', concluído: 'DONE', done: 'DONE',
};

const PRIORITY_BY_LABEL: Record<string, string> = {
  baixa: 'LOW', low: 'LOW',
  média: 'MEDIUM', media: 'MEDIUM', medium: 'MEDIUM', normal: 'MEDIUM',
  alta: 'HIGH', high: 'HIGH',
  crítica: 'CRITICAL', critica: 'CRITICAL', critical: 'CRITICAL',
};

interface ParsedRow {
  line: number;
  raw: Record<string, string>;
  values: Record<string, string>;
  errors: { field: string; reason: string }[];
}

export interface ImportReceipt {
  imported: number;
  rejected: number;
  ids: string[];
  idempotencyKey: string;
  rejectedRows: { line: number; reason: string }[];
}

export interface ImportPreview {
  columns: string[];
  recognized: string[];
  unknownColumns: string[];
  validRows: { line: number; title: string; project?: string }[];
  rejected: { line: number; title: string; reason: string }[];
  totals: { rows: number; valid: number; rejected: number };
  companyId?: string;
  projectName?: string;
}

@Injectable()
export class TaskImportsService {
  constructor(private readonly prisma: PrismaService, private readonly redis: RedisService) {}

  /** O projeto de destino vem da tela (D8) — nunca da planilha. */
  async preview(file: { buffer: Buffer; originalname: string }, companyId: string, projectId: string, userId: string) {
    await this.assertCompany(companyId, 'companyId', userId);
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true, name: true, companyId: true } });
    if (!project || project.companyId !== companyId) throw new BadRequestException('Projeto não pertence à empresa ativa');
    const parsed = await this.parse(file);
    const preview = await this.validate(parsed, companyId);
    return { ...preview, companyId, projectName: project.name };
  }

  async commit(
    file: { buffer: Buffer; originalname: string },
    companyId: string,
    projectId: string,
    userId: string,
    idempotencyKey: string,
  ) {
    if (!idempotencyKey) throw new BadRequestException('Chave de idempotência é obrigatória (duplo clique não duplica)');
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true, companyId: true } });
    if (!project || project.companyId !== companyId) throw new BadRequestException('Projeto não pertence à empresa ativa');
    await this.assertCompany(companyId, 'companyId', userId);

    // D10 + resultado desconhecido: a chave responde "já processada" em vez de repetir.
    const key = `imports:tasks:${userId}:${idempotencyKey}`;
    type Stored = { status: string; receipt?: ImportReceipt };
    const existing = await this.redis.get<Stored>(key);
    if (existing?.status === 'done') return { ...existing.receipt!, duplicateOf: idempotencyKey };
    if (existing?.status === 'running') {
      throw new ConflictException('Importação em andamento com esta chave — aguarde e confira a lista antes de repetir');
    }
    await this.redis.set(key, { status: 'running' }, 86_400);

    const parsed = await this.parse(file);
    const plan = await this.buildPlan(parsed, companyId);
    const rows = plan.filter((p) => p.errors.length === 0);

    try {
      const created = await this.prisma.$transaction(
        rows.map((r) =>
          this.prisma.task.create({
            data: {
              title: r.values.title,
              description: r.values.description || undefined,
              status: (r.values.status as any) ?? 'BACKLOG',
              priority: (r.values.priority as any) ?? 'MEDIUM',
              dueDate: r.values.dueDate ? new Date(r.values.dueDate) : undefined,
              assigneeId: r.values.assigneeId || undefined,
              projectId,
              creatorId: userId,
            },
            select: { id: true },
          }),
        ),
      );
      const receipt: ImportReceipt = {
        imported: created.length,
        rejected: plan.length - rows.length,
        ids: created.map((c) => c.id),
        idempotencyKey,
        rejectedRows: plan.filter((p) => p.errors.length > 0).map((p) => ({ line: p.line, reason: p.errors.map((e) => `${e.field}: ${e.reason}`).join('; ') })),
      };
      await this.redis.set(key, { status: 'done', receipt }, 86_400);
      return receipt;
    } catch (e) {
      // Transação não completou: não repetimos por conta própria — orientamos a conferir.
      await this.redis.set(key, { status: 'failed', message: String((e as Error).message) }, 3600);
      throw new ConflictException('Importação falhou antes de gravar nada; confira a lista antes de repetir com outra chave');
    }
  }

  // ── Formato por conteúdo, nunca por extensão ────────────────────────────────
  async parse(file: { buffer: Buffer; originalname: string }): Promise<ParsedRow[]> {
    const buf = file.buffer;
    if (!buf?.length) throw new BadRequestException('Arquivo vazio');
    if (buf.length > IMPORT_MAX_BYTES) throw new BadRequestException(`Arquivo acima de ${IMPORT_MAX_BYTES / 1024 / 1024} MB (D9)`);

    // XLS legado: magic bytes OLE CF¹¹ — recusado com o motivo (D7 espera o dono).
    if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) {
      throw new UnsupportedMediaTypeException('XLS legado não é aceito (D7): exporte como CSV ou XLSX');
    }
    const isZip = buf[0] === 0x50 && buf[1] === 0x4b; // "PK" — xlsx é zip
    if (isZip) return this.parseXlsx(buf);

    const text = buf.toString('utf-8');
    if (/<\?xml|<html|<table/i.test(text.slice(0, 512))) throw new UnsupportedMediaTypeException('Precisa ser CSV ou XLSX');
    return this.parseRows(parseCsv(text));
  }

  private async parseXlsx(buf: Buffer): Promise<ParsedRow[]> {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(buf as any);
    } catch {
      throw new BadRequestException('XLSX inválido ou corrompido');
    }
    const sheet = wb.worksheets[0];
    if (!sheet) throw new BadRequestException('XLSX sem planilha');
    const matrix: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell) => cells.push(this.text(cell)));
      matrix.push(cells);
    });
    if (matrix.length > IMPORT_MAX_ROWS + 1) throw new BadRequestException(`Mais de ${IMPORT_MAX_ROWS} linhas (D9)`);
    return this.parseRows(matrix);
  }

  /** Célula vira texto (sem avaliar fórmula): o valor é o que a célula mostra. */
  private text(cell: ExcelJS.Cell): string {
    try {
      const t = cell.text;
      if (typeof t === 'string' && t.trim() !== '[object Object]') return t.trim();
    } catch { /* value com fórmula sem cache */ }
    const v = cell.value as any;
    if (v == null) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (typeof v === 'object' && v.result != null) return String(v.result).trim();
    if (typeof v === 'object' && v.richText) return v.richText.map((r: any) => r.text ?? '').join('').trim();
    return String(v).trim();
  }

  private parseRows(matrix: string[][]): ParsedRow[] {
    if (!matrix.length) throw new BadRequestException('Planilha sem linhas');
    const headerRow = matrix[0].map((h) => h.trim());
    const keys = headerRow.map((h) => HEADERS[h.toLowerCase()] ?? null);
    if (!keys.includes('title')) throw new BadRequestException('Coluna obrigatória "Título" não encontrada');
    const dataRows = matrix.slice(1).filter((r) => r.some((c) => c.trim() !== ''));
    if (dataRows.length > IMPORT_MAX_ROWS) throw new BadRequestException(`Mais de ${IMPORT_MAX_ROWS} linhas (D9)`);
    return dataRows.map((r, i) => {
      const values: Record<string, string> = {};
      const raw: Record<string, string> = {};
      keys.forEach((k, c) => {
        if (!k) return;
        const val = (r[c] ?? '').trim();
        if (val) values[k] = val;
        raw[k] = val;
      });
      return { line: i + 2, raw, values, errors: [] };
    });
  }

  // ── Validação (D10: o que passa, passa; o que falha volta com motivo) ───────
  async buildPlan(parsed: ParsedRow[], companyId: string): Promise<ParsedRow[]> {
    const emails = [...new Set(parsed.map((p) => p.values.assigneeEmail?.toLowerCase()).filter(Boolean) as string[])];
    const members = emails.length
      ? await this.prisma.user.findMany({
          where: { email: { in: emails }, companies: { some: { companyId } } },
          select: { id: true, email: true },
        })
      : [];
    const byEmail = new Map(members.map((m) => [m.email.toLowerCase(), m.id]));

    for (const p of parsed) {
      p.errors = [];
      if (!p.values.title) p.errors.push({ field: 'Título', reason: 'obrigatório' });
      if (p.values.status) {
        const mapped = STATUS_BY_LABEL[p.values.status.toLowerCase()];
        if (!mapped) {
          p.errors.push({ field: 'Status', reason: `desconhecido "${p.values.status}" (use Backlog, Em dev, Testes, Validação ou Finalizado)` });
        } else {
          p.values.status = mapped; // o banco só vê o enum, nunca o rótulo
        }
      }
      if (p.values.priority) {
        const mapped = PRIORITY_BY_LABEL[p.values.priority.toLowerCase()];
        if (!mapped) {
          p.errors.push({ field: 'Prioridade', reason: `desconhecida "${p.values.priority}" (use Baixa, Média, Alta ou Crítica)` });
        } else {
          p.values.priority = mapped;
        }
      }
      if (p.values.dueDate) {
        const iso = this.parseDate(p.values.dueDate);
        if (!iso) p.errors.push({ field: 'Prazo', reason: `data inválida "${p.values.dueDate}" (use DD/MM/AAAA)` });
        else p.values.dueDate = iso;
      }
      if (p.values.assigneeEmail) {
        const id = byEmail.get(p.values.assigneeEmail.toLowerCase());
        if (!id) p.errors.push({ field: 'Responsável', reason: `"${p.values.assigneeEmail}" não é membro desta empresa` });
        else p.values.assigneeId = id;
      }
    }
    return parsed;
  }

  /** Data determinística: sempre UTC, independente do fuso do servidor. */
  private parseDate(value: string): string | null {
    const v = value.trim();
    const br = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (br) {
      const [, dd, mm, yyyy] = br;
      const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd));
      if (d.getUTCDate() !== +dd || d.getUTCMonth() !== +mm - 1 || d.getUTCFullYear() !== +yyyy) return null;
      return d.toISOString();
    }
    const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      const [, yyyy, mm, dd] = iso;
      const d = new Date(Date.UTC(+yyyy, +mm - 1, +dd));
      return isNaN(d.getTime()) ? null : d.toISOString();
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(v)) {
      const d = new Date(v);
      return isNaN(d.getTime()) ? null : d.toISOString();
    }
    return null;
  }

  async validate(parsed: ParsedRow[], companyId: string): Promise<ImportPreview> {
    const plan = await this.buildPlan(parsed, companyId);
    const columns = [...new Set(parsed.flatMap((p) => Object.keys(p.raw)))];
    return {
      columns,
      recognized: columns,
      unknownColumns: [],
      validRows: plan.filter((p) => !p.errors.length).slice(0, 100).map((p) => ({ line: p.line, title: p.values.title })),
      rejected: plan.filter((p) => p.errors.length).map((p) => ({
        line: p.line, title: p.values.title ?? '(sem título)',
        reason: p.errors.map((e) => `${e.field}: ${e.reason}`).join('; '),
      })),
      totals: { rows: plan.length, valid: plan.filter((p) => !p.errors.length).length, rejected: plan.filter((p) => p.errors.length).length },
    };
  }

  private async assertCompany(id: string, label: string, userId: string) {
    const ids = await memberCompanyIds(this.prisma, userId);
    if (!ids.includes(id)) throw new BadRequestException(`${label} não é empresa do usuário`);
  }

  // ── Modelo da planilha (cabeçalhos em português) ───────────────────────────
  async template(format: 'csv' | 'xlsx') {
    const headers = ['Título', 'Descrição', 'Status', 'Prioridade', 'Prazo', 'Responsável'];
    const example = ['Comprar caixas de arquivo', 'Migrar a papelada do armário', 'Backlog', 'Alta', '15/12/2026', 'ana@empresa.com'];
    if (format === 'csv') {
      const body = [headers, example].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n');
      return { type: 'text/csv', filename: 'modelo-importacao-tarefas.csv', data: Buffer.from('\ufeff' + body, 'utf-8') };
    }
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Tarefas');
    ws.addRow(headers);
    ws.addRow(example);
    ws.getRow(1).font = { bold: true };
    const buf = await wb.xlsx.writeBuffer();
    return { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename: 'modelo-importacao-tarefas.xlsx', data: Buffer.from(buf) };
  }
}
