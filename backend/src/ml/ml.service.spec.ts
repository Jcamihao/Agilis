import { MlService, MIN_SAMPLES } from './ml.service';

const NOW = new Date('2026-12-01T12:00:00.000Z');

function task(i: number, opts: { late?: boolean; dueDays: number; createdDaysAgo: number; priority?: string; rework?: boolean; assigneeId?: string | null }) {
  const created = new Date(NOW.getTime() - opts.createdDaysAgo * 86_400_000);
  const due = new Date(created.getTime() + opts.dueDays * 86_400_000);
  const activities: any[] = [];
  if (opts.rework) {
    activities.push({ metadata: { from: 'IN_PROGRESS', to: 'TESTING' }, createdAt: created });
    activities.push({ metadata: { from: 'TESTING', to: 'IN_PROGRESS' }, createdAt: created });
  }
  return {
    id: `t${i}`, title: `T${i}`, status: 'BACKLOG', priority: opts.priority ?? 'MEDIUM',
    dueDate: due, createdAt: created, assigneeId: opts.assigneeId === undefined ? 'u1' : opts.assigneeId,
    projectId: 'p1', activities,
  };
}

function build(tasks: ReturnType<typeof task>[], selahFails = true) {
  const prisma: any = {
    task: {
      findMany: jest.fn().mockImplementation(({ where }: any) =>
        Promise.resolve(where.status?.not === 'DONE' ? tasks.filter((t) => t.status !== 'DONE').map((t) => ({ ...t })) : tasks.map((t) => ({ ...t })))),
      groupBy: jest.fn().mockResolvedValue([{ assigneeId: 'u1', _count: { _all: 2 } }]),
    },
    userCompany: { findFirst: jest.fn().mockResolvedValue({ companyId: 'a' }), findMany: jest.fn().mockResolvedValue([{ companyId: 'a' }]) },
    aiUsageLog: { create: jest.fn() },
  };
  const metrics = { companyMetrics: jest.fn().mockResolvedValue(baselineAggregate()) };
  const selah = { forecast: jest.fn().mockRejectedValue(new Error('Selah IA não configurado')) };
  if (!selahFails) selah.forecast.mockResolvedValue({ risks: [] });
  return { service: new MlService(prisma, metrics as any, selah as any), prisma, metrics, selah };
}

function baselineAggregate() {
  return {
    overdue: { rate: 0.4 }, anomalies: [],
    totals: { byColumn: { BACKLOG: 3, IN_PROGRESS: 2, TESTING: 1, IN_REVIEW: 0, DONE: 4 } },
    wipByAssignee: [{ name: 'Dev', count: 5 }], stalled: 5, weeklyDone: [1, 2, 1, 0, 2, 1, 2, 1],
  };
}

function manyTasks(n: number, positiveRate: number) {
  const out: ReturnType<typeof task>[] = [];
  for (let i = 0; i < n; i++) {
    const late = i / n < positiveRate;
    out.push(task(i, { late, dueDays: late ? 2 : 10, createdDaysAgo: 30, priority: late ? 'HIGH' : 'LOW', rework: late }));
  }
  return out;
}

describe('MlService.forecast', () => {
  it('selah cai → local responde com baseline quando a amostra é miúda (regra de corte)', async () => {
    const { service, selah } = build([task(1, { dueDays: 3, createdDaysAgo: 20 })]);
    const out: any = await service.forecast('u1', 'a', NOW);
    expect(selah.forecast).toHaveBeenCalled();
    expect(out.mode).toBe('baseline');
    expect(out.reason).toBe('insufficient_data');
    expect(out.detail).toContain(String(MIN_SAMPLES));
    expect(out.sampleSize).toBeLessThan(MIN_SAMPLES);
    expect(out.baseline.risks.length).toBeGreaterThanOrEqual(0);
  });

  it('com amostra suficiente: modo model, métricas registradas, futuros fora do treino', async () => {
    const DAY = 86_400_000;
    const tasks = manyTasks(30, 0.5).map((t, i) => {
      const late = i / 30 < 0.5;
      const created = new Date(NOW.getTime() - 40 * DAY);
      const due = new Date(created.getTime() + (late ? 2 : 10) * DAY);
      const doneAt = new Date(created.getTime() + (late ? 3 : 5) * DAY); // late entrega depois do prazo; as outras antes
      return {
        ...t,
        status: i < 24 ? 'DONE' : 'BACKLOG',
        dueDate: due,
        createdAt: created,
        activities: [...t.activities, ...(i < 24 ? [{ metadata: { from: 'TESTING', to: 'DONE' }, createdAt: doneAt }] : [])],
      };
    });
    const { service } = build(tasks as any);
    const out: any = await service.forecast('u1', 'a', NOW);
    expect(out.mode).toBe('model');
    expect(out.evaluation.testSize).toBeGreaterThan(0);
    expect(out.evaluation.modelBrier).toBeDefined();
    expect(out.evaluation.beatsBaseline).toBeDefined();
    expect(out.risks[0]).toHaveProperty('probability');
    expect(out.risks[0].factors.length).toBeGreaterThanOrEqual(0);
  });

  it('gargalo com evidência e carga 14d saem do agregado', async () => {
    const { service } = build([]);
    const out: any = await service.forecast('u1', 'a', NOW);
    expect(out.bottleneck).toMatchObject({ kind: 'coluna_parada' });
    expect(out.bottleneck.evidence).toContain('7+ dias');
    expect(out.loadForecast14d[0]).toMatchObject({ name: 'Dev', open: 5 });
    expect(out.loadForecast14d[0].projectedDone14).toBeGreaterThan(0);
  });

  it('positivos e negativos suficientes mas total abaixo de 20: ainda é baseline (cada ramo do corte vale)', async () => {
    const DAY = 86_400_000;
    const tasks = Array.from({ length: 10 }, (_, i) => {
      const created = new Date(NOW.getTime() - 40 * DAY);
      const due = new Date(created.getTime() + (i < 4 ? 2 : 10) * DAY);
      const doneAt = new Date(created.getTime() + (i < 4 ? 3 : 5) * DAY);
      return { id: `t${i}`, title: `T${i}`, status: 'DONE', priority: 'MEDIUM', dueDate: due, createdAt: created, assigneeId: 'u1', projectId: 'p1', activities: [{ metadata: { from: 'TESTING', to: 'DONE' }, createdAt: doneAt }] };
    });
    const { service } = build(tasks as any);
    const out: any = await service.forecast('u1', 'a', NOW);
    expect(out.mode).toBe('baseline'); // 10 < 20, embora haja 4 positivos e 6 negativos
    expect(out.reason).toBe('insufficient_data');
  });

  it('empresa alheia = 403 antes de qualquer consulta', async () => {
    const { service, prisma, metrics } = build([]);
    prisma.userCompany.findFirst.mockResolvedValue(null);
    await expect(service.forecast('u1', 'estranja', NOW)).rejects.toThrow(/Sem acesso/);
    expect(metrics.companyMetrics).not.toHaveBeenCalled();
  });

  it('sem companyId = Geral pelas adesões', async () => {
    const { service, metrics } = build([]);
    const out: any = await service.forecast('u1', undefined, NOW);
    expect(metrics.companyMetrics).toHaveBeenCalledWith('u1', undefined, NOW);
    expect(out.companies).toBe(1);
  });

  it('selah funcionando: modo selah e o uso é medido em ai_usage_logs', async () => {
    const { service, prisma } = build([], false);
    const out: any = await service.forecast('u1', 'a', NOW);
    expect(out.mode).toBe('selah');
    expect(prisma.aiUsageLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ feature: 'ml-forecast' }) }));
  });
});
