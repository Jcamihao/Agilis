import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MetricsService } from '../metrics/metrics.service';
import { SelahAiClientService } from '../ai/selah-ai-client.service';
import { memberCompanyIds } from '../common/company-scope';
import { accuracyAt05, baselineProbs, brierScore, predictWith, temporalSplit, trainLogistic, TrainedModel } from './ml.model';

export const FEATURE_NAMES = ['dias_ate_prazo_na_criacao', 'peso_prioridade', 'wip_do_responsavel', 'horas_de_vida_vs_72h', 'taxa_de_atraso_padrao', 'teve_retrabalho', 'sem_responsavel'] as const;

/** Regra de corte do plano: abaixo disto a rota devolve SÓ o baseline e diz o motivo. */
export const MIN_SAMPLES = 20;
export const MIN_POSITIVES = 3;

interface RiskSample {
  taskId: string;
  timeKey: number; // epoch do prazo — a régua da separação por tempo
  features: number[];
  label: 0 | 1; // atrasada? (entregue depois do prazo, ou vencida e viva)
}

export interface TaskRisk {
  taskId: string;
  title: string;
  probability: number;
  factors: { name: string; direction: 'aumenta' | 'diminui' }[];
}

@Injectable()
export class MlService {
  private readonly logger = new Logger(MlService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly metrics: MetricsService,
    private readonly selah: SelahAiClientService,
  ) {}

  private async scope(userId: string, companyId?: string): Promise<string[]> {
    if (!companyId) return memberCompanyIds(this.prisma, userId);
    const member = await this.prisma.userCompany.findFirst({ where: { companyId, userId } });
    if (!member) throw new ForbiddenException('Sem acesso a esta empresa');
    return [companyId];
  }

  async forecast(userId: string, companyId?: string, now: Date = new Date()) {
    const scope = await this.scope(userId, companyId);
    const aggregate = await this.metrics.companyMetrics(userId, companyId, now);

    const samples = await this.buildSamples(scope, now);
    const base = {
      evaluatedAt: now.toISOString(),
      companies: scope.length,
      sampleSize: samples.length,
      featureNames: FEATURE_NAMES,
      bottleneck: pickBottleneck(aggregate),
      loadForecast14d: buildLoadForecast(aggregate),
      anomalies: aggregate.anomalies,
    };

    // Selah primeiro (D12): se o Selah servir a previsão, ela manda; qualquer falha
    // (desligado, sem chave, timeout, 500) cai no caminho local — nunca derruba a tela.
    try {
      const served = await this.selah.forecast({ samples: samples.length, aggregate, now: now.toISOString() });
      await this.logUsage(scope[0], served);
      return { ...base, mode: 'selah' as const, selah: served };
    } catch (error: any) {
      this.logger.debug(`Selah indisponível para previsão; seguindo com o caminho local: ${error?.message}`);
    }

    // Regra de corte do plano.
    const positives = samples.filter((s) => s.label === 1).length;
    if (samples.length < MIN_SAMPLES || positives < MIN_POSITIVES || samples.length - positives < MIN_POSITIVES) {
      return {
        ...base,
        mode: 'baseline' as const,
        reason: 'insufficient_data',
        detail: `Previsão própria precisa de ao menos ${MIN_SAMPLES} tarefas com desfecho e ${MIN_POSITIVES} atrasadas; há ${samples.length} (desse total, ${positives} atrasadas).`,
        baseline: { overdueRate: aggregate.overdue.rate, risks: liveRisks(samples, null, aggregate.overdue.rate) },
      };
    }

    // Separação por tempo (nunca embaralhar o futuro no treino).
    const { train, test } = temporalSplit(samples);
    const model = trainLogistic(train.map((s) => s.features), train.map((s) => s.label));
    const trainRate = train.reduce((a, s) => a + s.label, 0) / train.length;

    const testProbs = test.map((s) => predictWith(model, s.features).p);
    const y = test.map((s) => s.label);
    const modelBrier = brierScore(testProbs, y);
    const baselineBrier = brierScore(baselineProbs(trainRate, test.length), y);

    const metrics = {
      testSize: test.length,
      modelBrier: round4(modelBrier),
      baselineBrier: round4(baselineBrier),
      modelAccuracy: round4(accuracyAt05(testProbs, y)),
      baselineAccuracy: round4(accuracyAt05(baselineProbs(trainRate, test.length), y)),
      beatsBaseline: modelBrier < baselineBrier,
      trainRate: round4(trainRate),
    };

    // Riscos ao vivo: tarefas ainda vivas (podem ser menos que o corte — o risco é
    // informativo; o corte vale para o modelo ser treinado, não para esconder número).
    const live = await this.liveSamples(scope, now);
    return {
      ...base,
      mode: 'model' as const,
      evaluation: metrics,
      baseline: { overdueRate: round4(trainRate) },
      risks: liveRisks(live, model, trainRate),
    };
  }

  /** Amostras com desfecho conhecido: concluídas (late = entregue após o prazo) e vencidas vivas. */
  private async buildSamples(companyIds: string[], now: Date): Promise<RiskSample[]> {
    const tasks = await this.prisma.task.findMany({
      where: { project: { companyId: { in: companyIds } }, dueDate: { not: null } },
      select: {
        id: true, title: true, status: true, priority: true, dueDate: true, createdAt: true,
        assigneeId: true, projectId: true,
        activities: { where: { action: 'status_changed' }, orderBy: { createdAt: 'asc' }, select: { metadata: true, createdAt: true } },
      },
    });
    const wipByAssignee = await this.openCountByAssignee(companyIds);
    const rework = new Set<string>();
    for (const t of tasks) {
      for (const a of t.activities) {
        const m = a.metadata as { from?: string; to?: string } | null;
        if (m?.from && m?.to && ORDER[m.to] !== undefined && ORDER[m.from] !== undefined && ORDER[m.to] < ORDER[m.from]) rework.add(t.id);
      }
    }

    const out: RiskSample[] = [];
    for (const t of tasks) {
      const doneAt = t.status === 'DONE' ? pickDoneAt(t.activities) : null;
      const known = t.status === 'DONE' || t.dueDate.getTime() < now.getTime();
      if (!known) continue;
      const label: 0 | 1 = doneAt ? (doneAt.getTime() > t.dueDate.getTime() ? 1 : 0) : 1;
      out.push({
        taskId: t.id,
        timeKey: t.dueDate.getTime(),
        features: featuresOf(t, now, wipByAssignee, rework),
        label,
      });
    }
    return out;
  }

  /** Tarefas vivas com prazo (para o risco ao vivo); features calculadas como em produção. */
  private async liveSamples(companyIds: string[], now: Date): Promise<RiskSample[]> {
    const tasks = await this.prisma.task.findMany({
      where: { project: { companyId: { in: companyIds } }, dueDate: { not: null }, status: { not: 'DONE' } },
      select: {
        id: true, title: true, status: true, priority: true, dueDate: true, createdAt: true,
        assigneeId: true, projectId: true,
        activities: { where: { action: 'status_changed' }, orderBy: { createdAt: 'asc' }, select: { metadata: true, createdAt: true } },
      },
    });
    const wipByAssignee = await this.openCountByAssignee(companyIds);
    const rework = new Set<string>();
    for (const t of tasks) {
      for (const a of t.activities) {
        const m = a.metadata as { from?: string; to?: string } | null;
        if (m?.from && m?.to && ORDER[m.to] !== undefined && ORDER[m.from] !== undefined && ORDER[m.to] < ORDER[m.from]) rework.add(t.id);
      }
    }
    return tasks.map((t) => ({ taskId: t.id, title: t.title, timeKey: t.dueDate.getTime(), features: featuresOf(t, now, wipByAssignee, rework), label: 0 as 0 | 1 }));
  }

  private async openCountByAssignee(companyIds: string[]): Promise<Map<string, number>> {
    const rows = await this.prisma.task.groupBy({
      by: ['assigneeId'],
      where: { project: { companyId: { in: companyIds } }, status: { not: 'DONE' }, assigneeId: { not: null } },
      _count: { _all: true },
    });
    return new Map(rows.filter((r) => r.assigneeId).map((r) => [r.assigneeId as string, r._count._all]));
  }

  private async logUsage(companyId: string, served: Record<string, unknown>) {
    try {
      await this.prisma.aiUsageLog.create({
        data: { companyId, feature: 'ml-forecast', requestChars: 512, responseChars: JSON.stringify(served ?? {}).length },
      });
    } catch { /* medição não pode derrubar a previsão */ }
  }
}

const ORDER: Record<string, number> = { BACKLOG: 0, IN_PROGRESS: 1, TESTING: 2, IN_REVIEW: 3, DONE: 4 };
const PRIORITY_WEIGHT: Record<string, number> = { LOW: 0.25, MEDIUM: 0.5, HIGH: 0.75, CRITICAL: 1 };

function pickDoneAt(activities: { metadata: any; createdAt: Date }[]): Date | null {
  for (const a of activities) {
    const m = a.metadata as { to?: string } | null;
    if (m?.to === 'DONE') return a.createdAt;
  }
  return null;
}

function featuresOf(
  task: { id: string; priority: string; dueDate: Date; createdAt: Date; assigneeId: string | null; activities: { metadata: any }[] },
  now: Date,
  wipByAssignee: Map<string, number>,
  rework: Set<string>,
): number[] {
  const DAY = 86_400_000;
  const daysToDueAtCreation = (task.dueDate.getTime() - task.createdAt.getTime()) / DAY;
  const lifeHours = (now.getTime() - task.createdAt.getTime()) / 3_600_000;
  return [
    daysToDueAtCreation,
    PRIORITY_WEIGHT[task.priority] ?? 0.5,
    task.assigneeId ? wipByAssignee.get(task.assigneeId) ?? 0 : 0,
    Math.log1p(Math.max(0, lifeHours)),
    0, // taxa de atraso padrão — zero no vetor: o baseline é informado à parte, não entra como feature
    rework.has(task.id) ? 1 : 0,
    task.assigneeId ? 0 : 1,
  ];
}

function liveRisks(samples: RiskSample[], model: TrainedModel | null, fallbackRate: number | null): TaskRisk[] {
  const rate = fallbackRate ?? 0;
  return samples
    .map((s) => {
      if (!model) {
        return { taskId: s.taskId, title: (s as any).title ?? '', probability: round4(rate), factors: [{ name: 'taxa_histórica_de_atraso', direction: 'aumenta' as const }] };
      }
      const { p, factors } = predictWith(model, s.features);
      const top = factors
        .filter((f) => Math.abs(f.contribution) > 0.05)
        .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
        .slice(0, 3)
        .map((f) => ({ name: FEATURE_NAMES[f.index], direction: (f.contribution >= 0 ? 'aumenta' : 'diminui') as 'aumenta' | 'diminui' }));
      return { taskId: s.taskId, title: (s as any).title ?? '', probability: round4(p), factors: top };
    })
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 20);
}

function pickBottleneck(aggregate: any) {
  const stalled = aggregate.stalled ?? 0;
  const topColumn = Object.entries(aggregate.totals.byColumn ?? {})
    .filter(([k]) => k !== 'DONE')
    .sort((a, b) => (b[1] as number) - (a[1] as number))[0];
  const topPerson = (aggregate.wipByAssignee ?? [])[0];
  const candidates = [
    stalled > 0 ? { kind: 'coluna_parada' as const, name: '—', open: stalled, evidence: `${stalled} tarefa(s) há 7+ dias sem movimento`, probableCause: 'algo travou a fila; sem movimento, a coluna acumula' } : null,
    topColumn && (topColumn[1] as number) > 0 ? { kind: 'coluna' as const, name: topColumn[0], open: topColumn[1] as number, evidence: `${topColumn[1]} tarefa(s) abertas na coluna`, probableCause: 'a fila da coluna cresceu além do ritmo de saída' } : null,
    topPerson && topPerson.count > 2 ? { kind: 'pessoa' as const, name: topPerson.name, open: topPerson.count, evidence: `${topPerson.count} tarefas em andamento para a mesma pessoa`, probableCause: 'trabalho concentrado em uma pessoa vira fila invisível' } : null,
  ].filter(Boolean) as any[];
  return candidates.sort((a, b) => b.open - a.open)[0] ?? null;
}

/** Carga 14 dias (estatística, alimenta o mapa de calor da Fase 14): WIP atual vs. ritmo. */
function buildLoadForecast(aggregate: any) {
  const weekly = aggregate.weeklyDone ?? [];
  const weeklyMean = weekly.length ? weekly.reduce((a: number, b: number) => a + b, 0) / weekly.length : 0;
  return (aggregate.wipByAssignee ?? []).map((p: any) => {
    const capacityPerWeek = Math.max(0.5, weeklyMean || 1);
    const projectedDone14 = round4(capacityPerWeek * 2);
    const expectedOpenIn14 = round4(Math.max(0, p.count - projectedDone14));
    return { name: p.name, open: p.count, projectedDone14, expectedOpenIn14, overloaded: p.count > projectedDone14 * 1.5 && p.count > 3 };
  });
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
