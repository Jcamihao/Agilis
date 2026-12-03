import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { memberCompanyIds } from '../common/company-scope';
import { hoursBetween, linearRegression, movingAverage, outliersIqr, percentile, zScores } from './stats.util';

/** Ordem do fluxo (Fase 7) — voltar para trás é retrabalho. */
export const STATUS_ORDER = ['BACKLOG', 'IN_PROGRESS', 'TESTING', 'IN_REVIEW', 'DONE'] as const;
const WIP_STATUSES = ['IN_PROGRESS', 'TESTING', 'IN_REVIEW'];

export interface Segment { status: string; hours: number; open: boolean }

export interface ProjectMetricsPayload {
  projectId: string;
  projectName: string;
  computedAt: string;
  totals: { tasks: number; byColumn: Record<string, number>; wip: number; done: number };
  wipByAssignee: { id: string; name: string; count: number }[];
  stalled: { daysThreshold: number; count: number; top: { id: string; title: string; idleDays: number }[] };
  overdue: { withDue: number; late: number; rate: number | null };
  rework: { tasks: number; transitions: number };
  cycleTimeH: { samples: number; p50: number | null; p85: number | null; mean: number | null; max: number | null };
  timeInStatusH: Record<string, { samples: number; p50: number | null; p85: number | null }>;
  weeklyDone: number[];
  trendSlope: number | null;
  movingAvg3: number | null;
  zLastWeek: number | null;
  anomalies: { taskId: string; title: string; status: string; hoursInStatus: number; threshold: number }[];
  /** amostras cruas por projeto para o agregado da empresa não perder a distribuição */
  samples: { cycle: number[]; byStatus: Record<string, number[]> };
}

const DAY_MS = 86_400_000;

@Injectable()
export class MetricsService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Escopo (Fases 3 e 6): empresa conferida por adesão; sem companyId = Geral ──
  private async scope(userId: string, companyId?: string): Promise<string[]> {
    if (!companyId) return memberCompanyIds(this.prisma, userId);
    const member = await this.prisma.userCompany.findFirst({ where: { companyId, userId } });
    if (!member) throw new ForbiddenException('Sem acesso a esta empresa');
    return [companyId];
  }

  /**
   * Recalcula o que mudou (recálculo incremental): um projeto é sujo quando algum
   * tarefa ou atividade dele se moveu depois do último snapshot — os demais são
   * relidos do banco sem recompilar. Retorna o estado consolidado da empresa.
   */
  async refreshCompany(companyId: string, now: Date = new Date()): Promise<ProjectMetricsPayload[]> {
    const projects = await this.prisma.project.findMany({
      where: { companyId },
      select: { id: true, name: true },
    });
    const stored = await this.prisma.projectMetrics.findMany({ where: { companyId } });
    const byProject = new Map(stored.map((s) => [s.projectId, s]));

    const fresh: ProjectMetricsPayload[] = [];
    for (const project of projects) {
      const snapshot = byProject.get(project.id);
      if (snapshot) {
        const since = snapshot.computedAt;
        const [touchedTask, touchedActivity] = await Promise.all([
          this.prisma.task.findFirst({ where: { projectId: project.id, updatedAt: { gt: since } }, select: { id: true } }),
          this.prisma.activity.findFirst({
            where: { task: { projectId: project.id }, createdAt: { gt: since } },
            select: { id: true },
          }),
        ]);
        if (!touchedTask && !touchedActivity) {
          fresh.push(snapshot.metrics as unknown as ProjectMetricsPayload);
          continue;
        }
      }
      const payload = await this.computeProject(project.id, project.name, now);
      await this.prisma.projectMetrics.upsert({
        where: { projectId: project.id },
        create: { projectId: project.id, companyId, metrics: payload as never, computedAt: now },
        update: { metrics: payload as never, computedAt: now },
      });
      fresh.push(payload);
    }

    // Projeto apagado não deixa snapshot órfão.
    const ids = new Set(projects.map((p) => p.id));
    const orphans = stored.filter((s) => !ids.has(s.projectId)).map((s) => s.projectId);
    if (orphans.length) await this.prisma.projectMetrics.deleteMany({ where: { projectId: { in: orphans } } });

    return fresh;
  }

  async companyMetrics(userId: string, companyId?: string, now: Date = new Date()) {
    const scope = await this.scope(userId, companyId);
    const perCompany = await Promise.all(scope.map((cid) => this.refreshCompany(cid, now)));
    const payloads = perCompany.flat();
    // origem dos números (critério da Fase 14: nenhum número sem origem)
    return { companyId: companyId ?? null, companies: scope.length, evaluatedAt: now.toISOString(), ...this.aggregate(payloads) };
  }

  async projectMetrics(userId: string, projectId: string, now: Date = new Date()): Promise<ProjectMetricsPayload> {
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { id: true, name: true, companyId: true } });
    if (!project) throw new NotFoundException('Projeto não encontrado');
    await this.scope(userId, project.companyId);
    const all = await this.refreshCompany(project.companyId, now);
    const found = all.find((p) => p.projectId === projectId);
    if (!found) throw new NotFoundException('Projeto sem métricas');
    return found;
  }

  // ── Cálculo por projeto (determinístico: só epoch e contagem) ────────────────
  async computeProject(projectId: string, projectName: string, now: Date = new Date()): Promise<ProjectMetricsPayload> {
    const [tasks, activities] = await Promise.all([
      this.prisma.task.findMany({
        where: { projectId },
        select: {
          id: true, title: true, status: true, dueDate: true, createdAt: true, updatedAt: true,
          assignee: { select: { id: true, name: true } },
        },
      }),
      this.prisma.activity.findMany({
        where: { task: { projectId }, action: 'status_changed' },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const byTask = new Map<string, typeof activities>();
    for (const a of activities) {
      if (!a.taskId) continue;
      const list = byTask.get(a.taskId) ?? [];
      list.push(a);
      byTask.set(a.taskId, list);
    }

    const byColumn: Record<string, number> = { BACKLOG: 0, IN_PROGRESS: 0, TESTING: 0, IN_REVIEW: 0, DONE: 0 };
    const wipCount = new Map<string, { name: string; count: number }>();
    const cycle: number[] = [];
    const segmentsByStatus = new Map<string, number[]>();
    const allSegments = new Map<string, Segment[]>();
    let reworkTasks = 0;
    let reworkTransitions = 0;
    let withDue = 0;
    let late = 0;
    const stalledTop: { id: string; title: string; idleDays: number }[] = [];
    const STALLED_DAYS = 7;
    const weekBuckets = new Array<number>(8).fill(0);

    for (const task of tasks) {
      byColumn[task.status] = (byColumn[task.status] ?? 0) + 1;
      const active = WIP_STATUSES.includes(task.status);
      if (active && task.assignee) {
        const e = wipCount.get(task.assignee.id) ?? { name: task.assignee.name, count: 0 };
        e.count += 1;
        wipCount.set(task.assignee.id, e);
      }

      const acts = (byTask.get(task.id) ?? []).filter((a) => {
        const m = a.metadata as { from?: string; to?: string } | null;
        return !!m?.from && !!m?.to;
      });

      // Segmentos: começa em createdAt com o status inicial (from da primeira mudança;
      // sem histórico, o status atual vale desde a criação). Fecha em cada mudança; o
      // último fica aberto em tarefas vivas e fecha em `now` (vira "parado"/anomalia).
      const initial = acts.length ? (acts[0].metadata as { from: string }).from : task.status;
      const segments: Segment[] = [];
      let currentTime = task.createdAt;
      let currentStatus = initial;
      let firstDoneAt: Date | null = null;
      for (const a of acts) {
        const m = a.metadata as { from: string; to: string };
        if (m.to === 'DONE' && !firstDoneAt) firstDoneAt = a.createdAt;
        if (STATUS_ORDER.includes(m.to as never)) {
          segments.push({ status: currentStatus, hours: hoursBetween(currentTime, a.createdAt), open: false });
          currentTime = a.createdAt;
          currentStatus = m.to;
        }
        if (rank(m.to) < rank(m.from)) {
          reworkTransitions += 1;
        }
      }
      if (firstDoneAt) {
        // a estadia em DONE começa na primeira chegada a DONE; para métricas de
        // "tempo em status" ignoramos DONE aberto (é fila de concluídos, não trabalho)
        segments.push({ status: 'DONE', hours: hoursBetween(firstDoneAt, now), open: true });
      } else {
        segments.push({ status: currentStatus, hours: hoursBetween(currentTime, now), open: true });
      }
      allSegments.set(task.id, segments);
      for (const s of segments) {
        if (s.open || s.status === 'DONE') continue;
        const list = segmentsByStatus.get(s.status) ?? [];
        list.push(s.hours);
        segmentsByStatus.set(s.status, list);
      }
      if (acts.some((a) => rank((a.metadata as { to: string }).to) < rank((a.metadata as { from: string }).from))) reworkTasks += 1;

      if (firstDoneAt) cycle.push(hoursBetween(task.createdAt, firstDoneAt));
      if (firstDoneAt && task.dueDate) {
        withDue += 1;
        if (firstDoneAt.getTime() > task.dueDate.getTime()) late += 1;
      } else if (!firstDoneAt && task.dueDate) {
        withDue += 1;
        if (task.dueDate.getTime() < now.getTime()) late += 1;
      }

      if (active || task.status === 'BACKLOG') {
        const lastTouch = Math.max(
          task.updatedAt.getTime(),
          ...(acts.length ? [acts[acts.length - 1].createdAt.getTime()] : []),
        );
        const idleDays = Math.floor((now.getTime() - lastTouch) / DAY_MS);
        if (idleDays >= STALLED_DAYS) stalledTop.push({ id: task.id, title: task.title, idleDays });
      }

      if (firstDoneAt) {
        const weeksAgo = Math.floor((now.getTime() - firstDoneAt.getTime()) / (7 * DAY_MS));
        if (weeksAgo >= 0 && weeksAgo < 8) weekBuckets[7 - weeksAgo] += 1;
      }
    }

    const timeInStatusH: ProjectMetricsPayload['timeInStatusH'] = {};
    for (const status of STATUS_ORDER) {
      const vals = segmentsByStatus.get(status) ?? [];
      timeInStatusH[status] = { samples: vals.length, p50: percentile(vals, 50), p85: percentile(vals, 85) };
    }

    const anomalies = detectAnomalies(tasks, allSegments, segmentsByStatus);

    const weeklyDone = weekBuckets;
    const reg = linearRegression(weeklyDone);
    const z = zScores(weeklyDone);

    return {
      projectId,
      projectName,
      computedAt: now.toISOString(),
      totals: {
        tasks: tasks.length,
        byColumn,
        wip: WIP_STATUSES.reduce((a, s) => a + (byColumn[s] ?? 0), 0),
        done: byColumn.DONE,
      },
      wipByAssignee: [...wipCount.entries()]
        .map(([id, e]) => ({ id, name: e.name, count: e.count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      stalled: {
        daysThreshold: STALLED_DAYS,
        count: stalledTop.length,
        top: stalledTop.sort((a, b) => b.idleDays - a.idleDays || a.title.localeCompare(b.title)).slice(0, 10),
      },
      overdue: { withDue, late, rate: withDue ? round4(late / withDue) : null },
      rework: { tasks: reworkTasks, transitions: reworkTransitions },
      cycleTimeH: statsBlock(cycle),
      timeInStatusH,
      weeklyDone,
      trendSlope: reg ? round4(reg.slope) : null,
      movingAvg3: weeklyDone.length ? round4(movingAverage(weeklyDone, 3)[weeklyDone.length - 1]!) : null,
      zLastWeek: weeklyDone.length ? round4(z[z.length - 1]!) : null,
      anomalies,
      samples: { cycle, byStatus: Object.fromEntries(segmentsByStatus) },
    };
  }

  /** Consolida projetos (percentis sobre as amostras cruas, não sobre médias de médias). */
  aggregate(payloads: ProjectMetricsPayload[]) {
    const totals = { tasks: 0, wip: 0, done: 0, byColumn: { BACKLOG: 0, IN_PROGRESS: 0, TESTING: 0, IN_REVIEW: 0, DONE: 0 } as Record<string, number> };
    const wipByPerson = new Map<string, number>();
    const cycle: number[] = [];
    const byStatus = new Map<string, number[]>();
    const weekly = new Array<number>(8).fill(0);
    let withDue = 0;
    let late = 0;
    let reworkTasks = 0;
    let stalled = 0;
    const anomalies: ProjectMetricsPayload['anomalies'] = [];

    for (const p of payloads) {
      totals.tasks += p.totals.tasks;
      totals.wip += p.totals.wip;
      totals.done += p.totals.done;
      for (const [k, v] of Object.entries(p.totals.byColumn)) totals.byColumn[k] = (totals.byColumn[k] ?? 0) + v;
      for (const w of p.wipByAssignee) wipByPerson.set(w.name, (wipByPerson.get(w.name) ?? 0) + w.count);
      cycle.push(...p.samples.cycle);
      for (const [k, vals] of Object.entries(p.samples.byStatus)) byStatus.set(k, [...(byStatus.get(k) ?? []), ...vals]);
      p.weeklyDone.forEach((v, i) => (weekly[i] += v));
      withDue += p.overdue.withDue;
      late += p.overdue.late;
      reworkTasks += p.rework.tasks;
      stalled += p.stalled.count;
      anomalies.push(...p.anomalies);
    }

    const reg = linearRegression(weekly);
    const timeInStatusH: Record<string, { samples: number; p50: number | null; p85: number | null }> = {};
    for (const status of STATUS_ORDER) {
      const vals = byStatus.get(status) ?? [];
      timeInStatusH[status] = { samples: vals.length, p50: percentile(vals, 50), p85: percentile(vals, 85) };
    }
    return {
      totals: { ...totals, projects: payloads.length },
      wipByAssignee: [...wipByPerson.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      cycleTimeH: statsBlock(cycle),
      timeInStatusH,
      weeklyDone: weekly,
      trendSlope: reg ? round4(reg.slope) : null,
      overdue: { withDue, late, rate: withDue ? round4(late / withDue) : null },
      reworkTasks,
      stalled,
      anomalies: anomalies.sort((a, b) => b.hoursInStatus - a.hoursInStatus).slice(0, 10),
    };
  }
}

function rank(status: string): number {
  return STATUS_ORDER.indexOf(status as never);
}
function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
function statsBlock(values: number[]) {
  const finite = values.filter((n) => Number.isFinite(n));
  return {
    samples: finite.length,
    p50: percentile(finite, 50),
    p85: percentile(finite, 85),
    mean: finite.length ? round4(finite.reduce((a, b) => a + b, 0) / finite.length) : null,
    max: finite.length ? Math.max(...finite) : null,
  };
}

/**
 * Anomalia (baseline, sem ML): tarefa viva whose estadia ABERTA na coluna atual passa
 * do bigote superior (IQR 1.5) dos segmentos FECHADOS daquela coluna. Coluna com
 * menos de 4 fechados não inventa anomalia — o IQR mente com amostra miúda.
 */
function detectAnomalies(
  tasks: { id: string; title: string; status: string }[],
  segments: Map<string, Segment[]>,
  closed: Map<string, number[]>,
): ProjectMetricsPayload['anomalies'] {
  const out: ProjectMetricsPayload['anomalies'] = [];
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  for (const [taskId, segs] of segments) {
    const openSeg = segs[segs.length - 1];
    if (!openSeg?.open || openSeg.status === 'DONE') continue;
    const iqr = outliersIqr(closed.get(openSeg.status) ?? []);
    if (!iqr || openSeg.hours <= iqr.high) continue;
    const task = taskById.get(taskId)!;
    out.push({ taskId, title: task.title, status: openSeg.status, hoursInStatus: round4(openSeg.hours), threshold: round4(iqr.high) });
  }
  return out;
}
