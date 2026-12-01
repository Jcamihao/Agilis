import { UnsupportedMediaTypeException } from '@nestjs/common';
import { TaskImportsService } from './task-imports.service';

/** CSV mínimo com aspas/CRLF e detecção de delimitador — célula é texto. */
describe('csv.util', () => {
  const { parseCsv, detectDelimiter } = require('./csv.util');

  it('detecta ; quando fora de aspas', () => {
    expect(detectDelimiter('a;"b,c"')).toBe(';');
    expect(detectDelimiter('a,"b;c"')).toBe(',');
  });

  it('lê aspas escapadas, ; e CRLF', () => {
    const rows = parseCsv('Título;Prazo\r\n"Dizer ""oi""";05/12/2026\r\nX;06/12/2026');
    expect(rows).toEqual([['Título', 'Prazo'], ['Dizer "oi"', '05/12/2026'], ['X', '06/12/2026']]);
  });

  it('não come vírgula dentro de aspas', () => {
    const rows = parseCsv('a,b\n"uma, duas",3');
    expect(rows[1]).toEqual(['uma, duas', '3']);
  });
});

describe('TaskImportsService (importação)', () => {
  const build = (members: { id: string; email: string }[] = []) => {
    const prisma: any = {
      user: { findMany: jest.fn().mockResolvedValue(members) },
      userCompany: { findMany: jest.fn().mockResolvedValue([{ companyId: 'a' }]) },
      task: { create: jest.fn() },
      $transaction: jest.fn(),
    };
    const redis: any = { get: jest.fn().mockResolvedValue(null), set: jest.fn() };
    return { service: new TaskImportsService(prisma, redis), prisma };
  };

  const csv = (rows: string[][]) => Buffer.from(rows.map((r) => r.join(';')).join('\r\n'), 'utf-8');

  it('le CSV com BOM e mapeia colunas em português', async () => {
    const { service } = build([{ id: 'u2', email: 'ana@x.com' }]);
    const plan = await service.parse({
      buffer: Buffer.concat([Buffer.from('', 'utf-8'), csv([
        ['Título', 'Status', 'Prioridade', 'Prazo', 'Responsável'],
        ['Organizar pasta', 'Em dev', 'Alta', '05/12/2026', 'ana@x.com'],
      ])]),
      originalname: 'x.csv',
    });
    const v = await service.validate(plan, 'a');
    expect(v.totals.valid).toBe(1);
  });

  it('linha inválida vira recusa com motivo (D10), válidas continuam', async () => {
    const { service } = build([]);
    const plan = await service.parse({ buffer: csv([
      ['Título', 'Status', 'Prazo', 'Responsável'],
      ['Boa', 'Backlog', '01/12/2026', ''],
      ['', 'Backlog', '', ''],
      ['Sem data', 'NAO_EXISTE', '', ''],
      ['Data ruim', 'Backlog', '31/02/2026', ''],
      ['Email alheio', 'Backlog', '', 'fulano@x.com'],
    ]), originalname: 'x.csv' });
    const v = await service.validate(plan, 'a');
    expect(v.totals).toEqual({ rows: 5, valid: 1, rejected: 4 });
    const motivos = Object.fromEntries(v.rejected.map((r: any) => [r.title, r.reason]));
    expect(motivos['(sem título)']).toMatch(/obrigatório/);
    expect(motivos['Sem data']).toMatch(/Status/);
    expect(motivos['Data ruim']).toMatch(/31\/02\/2026/);
    expect(motivos['Email alheio']).toMatch(/não é membro/);
  });

  it('prazo é determinístico nos fusos do plano (UTC, São Paulo, Tóquio)', async () => {
    for (const tz of ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo']) {
      process.env.TZ = tz;
      const { service } = build();
      const plan = await service.parse({ buffer: csv([['Título', 'Prazo'], ['X', '05/12/2026']]), originalname: 'x.csv' });
      const v = await service.validate(plan, 'a');
      expect(v.totals.valid).toBe(1);
      expect(plan[0].values.dueDate).toBe('2026-12-05T00:00:00.000Z');
    }
    process.env.TZ = 'UTC';
  });

  it('XLS legado (magic bytes) é recusado com o motivo da D7', async () => {
    const { service } = build();
    const xls = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0]), Buffer.alloc(64)]);
    await expect(service.parse({ buffer: xls, originalname: 'planilha.xls' }))
      .rejects.toBeInstanceOf(UnsupportedMediaTypeException);
  });

  it('HTML disfarçado de csv é recusado', async () => {
    const { service } = build();
    await expect(service.parse({ buffer: Buffer.from('<html><table>x</table></html>'), originalname: 'x.csv' }))
      .rejects.toBeInstanceOf(UnsupportedMediaTypeException);
  });

  it('acima de 5 MB é recusado sem ler', async () => {
    const { service } = build();
    await expect(service.parse({ buffer: Buffer.alloc(5 * 1024 * 1024 + 1), originalname: 'g.csv' }))
      .rejects.toThrow(/5 MB/);
  });

  it('acima de 1000 linhas é recusado', async () => {
    const { service } = build();
    const rows = [['Título'], ...Array.from({ length: 1001 }, (_, i) => [`t${i}`])];
    await expect(service.parse({ buffer: csv(rows), originalname: 'g.csv' })).rejects.toThrow(/1000/);
  });

  it('sem coluna Título não importa', async () => {
    const { service } = build();
    await expect(service.parse({ buffer: csv([['Nome'], ['x']]), originalname: 'x.csv' })).rejects.toThrow(/Título/);
  });

  it('rótulos viram enum no plano (o banco nunca vê "Validação")', async () => {
    const { service } = build();
    const plan = await service.parse({ buffer: csv([['Título', 'Status', 'Prioridade'], ['X', 'Validação', 'Crítica']]), originalname: 'x.csv' });
    await service.buildPlan(plan, 'a');
    expect(plan[0].values.status).toBe('IN_REVIEW');
    expect(plan[0].values.priority).toBe('CRITICAL');
    expect(plan[0].errors).toEqual([]);
  });

  it('commit repete a mesma chave devolve o recibo guardado — não duplica', async () => {
    const { service, prisma } = build();
    prisma.project = { findUnique: jest.fn().mockResolvedValue({ id: 'p', companyId: 'a' }) };
    prisma.$transaction.mockResolvedValue([{ id: 't1' }]);
    const file = { buffer: csv([['Título'], ['X']]), originalname: 'x.csv' };
    const first = await service.commit(file, 'a', 'p', 'u1', 'k1');
    expect(first.imported).toBe(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    // redis.get do estado 'done' (simulando nova chamada depois da primeira)
    const stored = ((service as any).redis.set.mock.calls as any[]).slice(-1)[0];
    (service as any).redis.get.mockResolvedValue(stored[1]);
    const second = await service.commit(file, 'a', 'p', 'u1', 'k1');
    expect(second).toMatchObject({ imported: 1, duplicateOf: 'k1' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1); // a segunda chamada nao recriou nada
  });

  it('transação que falha não deixa marca de "concluída" e orienta conferir', async () => {
    const { service, prisma } = build();
    prisma.project = { findUnique: jest.fn().mockResolvedValue({ id: 'p', companyId: 'a' }) };
    prisma.$transaction.mockRejectedValue(new Error('banco caiu'));
    await expect(service.commit({ buffer: csv([['Título'], ['X']]), originalname: 'x.csv' }, 'a', 'p', 'u1', 'k2'))
      .rejects.toThrow(/confira a lista/);
    const estados = (service as any).redis.set.mock.calls.map((c: any[]) => c[1].status);
    expect(estados).toEqual(['running', 'failed']);
  });
});
