import { MetricsService } from './metrics.service';

const NOW = new Date('2026-12-01T12:00:00.000Z');

type TaskSeed = {
  id: string;
  title: string;
  status: string;
  dueDate?: string;
  createdAt: string;
  updatedAt?: string;
  assignee?: { id: string; name: string };
  changes?: { at: string; from: string; to: string }[];
};

function build(tasks: TaskSeed[]) {
  const activities = tasks.flatMap((t) =>
    (t.changes ?? []).map((c, i) => ({
      id: `${t.id}-a${i}`,
      taskId: t.id,
      action: 'status_changed',
      createdAt: new Date(c.at),
      metadata: { from: c.from, to: c.to },
    })),
  ).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  const projectRows: { projectId: string; companyId: string; metrics: unknown; computedAt: Date }[] = [];
  const prisma: any = {
    project: { findMany: jest.fn().mockResolvedValue([{ id: 'p1', name: 'P1' }]) },
    task: {
      findMany: jest.fn().mockResolvedValue(
        tasks.map((t) => ({
          id: t.id,
          title: t.title,
          status: t.status,
          dueDate: t.dueDate ? new Date(t.dueDate) : null,
          createdAt: new Date(t.createdAt),
          updatedAt: new Date(t.updatedAt ?? t.createdAt),
          assignee: t.assignee ?? null,
        })),
      ),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    activity: {
      findMany: jest.fn().mockResolvedValue(activities),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    projectMetrics: {
      findMany: jest.fn().mockResolvedValue([]),
      upsert: jest.fn(async ({ where, create }: any) => {
        const i = projectRows.findIndex((r) => r.projectId === where.projectId);
        const row = { projectId: where.projectId, companyId: create.companyId, metrics: create.metrics, computedAt: create.computedAt };
        if (i >= 0) projectRows[i] = row;
        else projectRows.push(row);
        return row;
      }),
      deleteMany: jest.fn(),
    },
    userCompany: { findFirst: jest.fn().mockResolvedValue({ companyId: 'a' }), findMany: jest.fn().mockResolvedValue([{ companyId: 'a' }]) },
  };
  return { service: new MetricsService(prisma), prisma };
}

describe('MetricsService.computeProject (casos de borda do plano)', () => {
  it('projeto vazio: zeros e nulls honestos, nada de NaN', async () => {
    const { service } = build([]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.totals).toEqual({ tasks: 0, byColumn: { BACKLOG: 0, IN_PROGRESS: 0, TESTING: 0, IN_REVIEW: 0, DONE: 0 }, wip: 0, done: 0 });
    expect(p.cycleTimeH.p50).toBeNull();
    expect(p.overdue.rate).toBeNull();
    expect(p.trendSlope).toBe(0); // 8 semanas zeradas = tendência achatada, não ausente
    expect(p.anomalies).toEqual([]);
  });

  it('uma tarefa só, sem histórico, sem data: sem ciclo, sem atraso', async () => {
    const { service } = build([{ id: 't1', title: 'Única', status: 'BACKLOG', createdAt: '2026-11-30T12:00:00.000Z' }]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.totals.tasks).toBe(1);
    expect(p.cycleTimeH.samples).toBe(0);
    expect(p.overdue).toEqual({ withDue: 0, late: 0, rate: null });
    // 1 dia parada < 7 → não está parada
    expect(p.stalled.count).toBe(0);
  });

  it('tempo de ciclo e por status: created→Dev 1d→Testes 2d→Finalizada, conferido à mão', async () => {
    const { service } = build([{
      id: 't1', title: 'Fluxo', status: 'DONE', createdAt: '2026-11-20T12:00:00.000Z',
      changes: [
        { at: '2026-11-21T12:00:00.000Z', from: 'BACKLOG', to: 'IN_PROGRESS' }, // 24h em Backlog
        { at: '2026-11-23T12:00:00.000Z', from: 'IN_PROGRESS', to: 'TESTING' }, // 48h em Em dev
        { at: '2026-11-24T12:00:00.000Z', from: 'TESTING', to: 'DONE' },        // 24h em Testes
      ],
    }]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.cycleTimeH.samples).toBe(1);
    expect(p.cycleTimeH.p50).toBeCloseTo(24 * 4, 6); // 4 dias
    expect(p.timeInStatusH.BACKLOG).toEqual({ samples: 1, p50: 24, p85: 24 });
    expect(p.timeInStatusH.IN_PROGRESS!.p50).toBe(48);
    expect(p.timeInStatusH.TESTING!.p50).toBe(24);
    expect(p.timeInStatusH.DONE!.samples).toBe(0); // DONE aberto não entra em "tempo em status"
  });

  it('retrabalho: volta de Validação para Em dev conta tarefa e transição', async () => {
    const { service } = build([{
      id: 't1', title: 'Volta', status: 'IN_PROGRESS', createdAt: '2026-11-25T12:00:00.000Z',
      changes: [
        { at: '2026-11-26T12:00:00.000Z', from: 'BACKLOG', to: 'IN_PROGRESS' },
        { at: '2026-11-27T12:00:00.000Z', from: 'IN_PROGRESS', to: 'TESTING' },
        { at: '2026-11-28T12:00:00.000Z', from: 'TESTING', to: 'IN_REVIEW' },
        { at: '2026-11-29T12:00:00.000Z', from: 'IN_REVIEW', to: 'IN_PROGRESS' }, // retrabalho
      ],
    }]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.rework).toEqual({ tasks: 1, transitions: 1 });
  });

  it('atraso: entregue depois do prazo conta; dentro do prazo não; sem prazo fora da conta', async () => {
    const { service } = build([
      { id: 'a', title: 'Atrasada', status: 'DONE', dueDate: '2026-11-22T00:00:00.000Z', createdAt: '2026-11-20T12:00:00.000Z', changes: [{ at: '2026-11-23T12:00:00.000Z', from: 'TESTING', to: 'DONE' }] },
      { id: 'b', title: 'No prazo', status: 'DONE', dueDate: '2026-11-24T00:00:00.000Z', createdAt: '2026-11-20T12:00:00.000Z', changes: [{ at: '2026-11-23T12:00:00.000Z', from: 'TESTING', to: 'DONE' }] },
      { id: 'c', title: 'Sem prazo', status: 'DONE', createdAt: '2026-11-20T12:00:00.000Z', changes: [{ at: '2026-11-23T12:00:00.000Z', from: 'TESTING', to: 'DONE' }] },
    ]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.overdue).toEqual({ withDue: 2, late: 1, rate: 0.5 });
  });

  it('WIP por pessoa e por coluna', async () => {
    const dev = { id: 'u2', name: 'Dev' };
    const { service } = build([
      { id: 'a', title: 'A', status: 'IN_PROGRESS', createdAt: NOW.toISOString(), assignee: dev },
      { id: 'b', title: 'B', status: 'TESTING', createdAt: NOW.toISOString(), assignee: dev },
      { id: 'c', title: 'C', status: 'DONE', createdAt: NOW.toISOString(), assignee: dev },
      { id: 'd', title: 'D', status: 'BACKLOG', createdAt: NOW.toISOString(), assignee: dev },
      { id: 'e', title: 'E', status: 'IN_REVIEW', createdAt: NOW.toISOString() },
    ]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.totals.wip).toBe(3);
    expect(p.totals.byColumn).toEqual({ BACKLOG: 1, IN_PROGRESS: 1, TESTING: 1, IN_REVIEW: 1, DONE: 1 });
    expect(p.wipByAssignee).toEqual([{ id: 'u2', name: 'Dev', count: 2 }]);
  });

  it('parada: sem movimento há 7+ dias; atividade renova a contagem', async () => {
    const { service } = build([
      { id: 'velha', title: 'Parada', status: 'IN_PROGRESS', createdAt: '2026-11-01T12:00:00.000Z', updatedAt: '2026-11-20T12:00:00.000Z' },
      { id: 'nova', title: 'Mexida', status: 'IN_PROGRESS', createdAt: '2026-11-01T12:00:00.000Z', updatedAt: '2026-11-30T12:00:00.000Z' },
      { id: 'ativa', title: 'Ativa', status: 'IN_PROGRESS', createdAt: '2026-11-01T12:00:00.000Z',
        changes: [{ at: '2026-11-30T12:00:00.000Z', from: 'BACKLOG', to: 'IN_PROGRESS' }] },
    ]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.stalled.count).toBe(1);
    expect(p.stalled.top[0]).toMatchObject({ id: 'velha', idleDays: 11 });
  });

  it('anomalia por IQR: estadia aberta acima do bigote da coluna (4+ fechados)', async () => {
    const closed = [
      { id: 'c1', title: 'C1', status: 'BACKLOG', createdAt: '2026-11-01T12:00:00.000Z', changes: [{ at: '2026-11-02T12:00:00.000Z', from: 'BACKLOG', to: 'IN_PROGRESS' }] }, // 24h
      { id: 'c2', title: 'C2', status: 'BACKLOG', createdAt: '2026-11-01T12:00:00.000Z', changes: [{ at: '2026-11-03T12:00:00.000Z', from: 'BACKLOG', to: 'IN_PROGRESS' }] }, // 48h
      { id: 'c3', title: 'C3', status: 'BACKLOG', createdAt: '2026-11-01T12:00:00.000Z', changes: [{ at: '2026-11-04T12:00:00.000Z', from: 'BACKLOG', to: 'IN_PROGRESS' }] }, // 72h
      { id: 'c4', title: 'C4', status: 'BACKLOG', createdAt: '2026-11-01T12:00:00.000Z', changes: [{ at: '2026-11-02T00:00:00.000Z', from: 'BACKLOG', to: 'IN_PROGRESS' }] }, // 12h
      // aberta há 30 dias em Backlog, com os fechados acima dando bigote ~108h → IQR flag
      { id: 'zumbi', title: 'Zumbi', status: 'BACKLOG', createdAt: '2026-11-01T12:00:00.000Z' },
    ];
    const { service } = build(closed);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.anomalies.map((a) => a.taskId)).toEqual(['zumbi']);
    expect(p.anomalies[0].status).toBe('BACKLOG');
  });

  it('determinístico nos fusos do plano: mesmos números em UTC, São Paulo e Tóquio', async () => {
    const seed: TaskSeed[] = [
      { id: 't1', title: 'Ciclo', status: 'DONE', dueDate: '2026-11-23T00:00:00.000Z', createdAt: '2026-11-20T12:00:00.000Z',
        changes: [{ at: '2026-11-23T09:30:00.000Z', from: 'TESTING', to: 'DONE' }] },
      { id: 't2', title: 'Viva', status: 'IN_PROGRESS', createdAt: '2026-10-20T12:00:00.000Z' },
    ];
    let baseline: unknown;
    for (const tz of ['UTC', 'America/Sao_Paulo', 'Asia/Tokyo']) {
      process.env.TZ = tz;
      const { service } = build(seed);
      const p = await service.computeProject('p1', 'P1', NOW);
      const { computedAt: _c, ...rest } = p;
      if (!baseline) baseline = rest;
      else expect(rest).toEqual(baseline);
    }
    process.env.TZ = 'UTC';
  });

  it('semanas de conclusão, tendência e média móvel', async () => {
    const { service } = build([
      { id: 'a', title: 'A', status: 'DONE', createdAt: '2026-11-27T12:00:00.000Z', changes: [{ at: '2026-11-28T12:00:00.000Z', from: 'IN_PROGRESS', to: 'DONE' }] }, // 0.5 sem atrás
      { id: 'b', title: 'B', status: 'DONE', createdAt: '2026-11-10T12:00:00.000Z', changes: [{ at: '2026-11-12T12:00:00.000Z', from: 'IN_PROGRESS', to: 'DONE' }] }, // 2 sem atrás
      { id: 'c', title: 'C', status: 'DONE', createdAt: '2026-11-03T12:00:00.000Z', changes: [{ at: '2026-11-05T12:00:00.000Z', from: 'IN_PROGRESS', to: 'DONE' }] }, // 3 sem atrás (fim do bucket 4?)
    ]);
    const p = await service.computeProject('p1', 'P1', NOW);
    expect(p.weeklyDone.reduce((a, b) => a + b, 0)).toBe(3);
    expect(p.movingAvg3).not.toBeNull();
  });
});

describe('MetricsService.refreshCompany (incremental) e escopo', () => {
  it('snapshot novo recalcula; limpo reaproveita sem tocar nas tasks', async () => {
    const { service, prisma } = build([{ id: 't1', title: 'X', status: 'BACKLOG', createdAt: NOW.toISOString() }]);
    await service.refreshCompany('a', NOW);
    expect(prisma.task.findMany).toHaveBeenCalledTimes(1);

    // snapshot armazenado "agora"; nada tocou o projeto depois → sem recálculo
    const storedRow = { projectId: 'p1', companyId: 'a', metrics: { totals: { tasks: 99 } }, computedAt: NOW };
    prisma.projectMetrics.findMany.mockResolvedValue([storedRow]);
    prisma.task.findFirst.mockResolvedValue(null);
    prisma.activity.findFirst.mockResolvedValue(null);
    prisma.task.findMany.mockClear();
    const second = await service.refreshCompany('a', new Date(NOW.getTime() + 3600_000));
    expect(prisma.task.findMany).not.toHaveBeenCalled();
    expect(second).toEqual([storedRow.metrics]);
  });

  it('atividade nova depois do snapshot marca o projeto como sujo', async () => {
    const { service, prisma } = build([{ id: 't1', title: 'X', status: 'BACKLOG', createdAt: NOW.toISOString() }]);
    await service.refreshCompany('a', NOW);
    prisma.projectMetrics.findMany.mockResolvedValue([{ projectId: 'p1', companyId: 'a', metrics: { old: true }, computedAt: NOW }]);
    prisma.activity.findFirst.mockResolvedValue({ id: 'act-nova' });
    prisma.task.findMany.mockClear();
    await service.refreshCompany('a', new Date(NOW.getTime() + 3600_000));
    expect(prisma.task.findMany).toHaveBeenCalledTimes(1);
  });

  it('projeto apagado não deixa snapshot órfão', async () => {
    const { service, prisma } = build([]);
    prisma.project.findMany.mockResolvedValue([]);
    prisma.projectMetrics.findMany.mockResolvedValue([{ projectId: 'fantasma', companyId: 'a', metrics: {}, computedAt: NOW }]);
    await service.refreshCompany('a', NOW);
    expect(prisma.projectMetrics.deleteMany).toHaveBeenCalledWith({ where: { projectId: { in: ['fantasma'] } } });
  });

  it('empresa alheia morre antes de calcular (isolamento A/B)', async () => {
    const { service, prisma } = build([]);
    prisma.userCompany.findFirst.mockResolvedValue(null);
    await expect(service.companyMetrics('u1', 'estranha')).rejects.toThrow(/Sem acesso/);
    expect(prisma.task.findMany).not.toHaveBeenCalled();
  });

  it('sem companyId agrega pelas adesões (Modo Geral)', async () => {
    const { service, prisma } = build([]);
    prisma.userCompany.findMany.mockResolvedValue([{ companyId: 'a' }, { companyId: 'b' }]);
    const out = await service.companyMetrics('u1');
    expect(out.companyId).toBeNull();
    expect(out.totals.projects).toBe(2); // um snapshot vazio por empresa
  });

  it('agregado da empresa usa as amostras cruas, não média de médias', async () => {
    const { service } = build([]);
    const p = (cycle: number[], weekly = [0, 0, 0, 0, 0, 0, 0, 0]): any => ({
      totals: { tasks: cycle.length, byColumn: { BACKLOG: 0, IN_PROGRESS: 0, TESTING: 0, IN_REVIEW: 0, DONE: cycle.length }, wip: 0, done: cycle.length },
      wipByAssignee: [], overdue: { withDue: 0, late: 0, rate: null }, rework: { tasks: 0, transitions: 0 },
      stalled: { count: 0, top: [] }, anomalies: [], cycleTimeH: {}, timeInStatusH: {},
      weeklyDone: weekly, trendSlope: null, movingAvg3: null, zLastWeek: null,
      samples: { cycle, byStatus: {} },
    });
    const agg = service.aggregate([p([10, 20, 30, 40]), p([100])]);
    // p50 global = 30 (média de p50 das partes seria 25/35 — prova que usa as cruas)
    expect(agg.cycleTimeH.p50).toBeCloseTo(30, 6);
    expect(agg.totals.tasks).toBe(5);
  });
});
