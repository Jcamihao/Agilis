import { CompaniesService } from './companies.service';

const DAY = 86_400_000;

const build = (doneRecently: { updatedAt: Date }[]) => {
  const prisma: any = {
    userCompany: { findFirst: jest.fn().mockResolvedValue({ id: 'm1' }) },
    task: {
      count: jest.fn().mockResolvedValue(3),
      findMany: jest.fn().mockResolvedValue(doneRecently),
    },
    project: { count: jest.fn().mockResolvedValue(2) },
    activity: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([{ id: 'u1', name: 'Ana', avatarUrl: null, _count: { assignedTasks: 4 } }]) },
  };
  return { service: new CompaniesService(prisma), prisma };
};

describe('CompaniesService.getDashboardStats', () => {
  it('returns the stat cards plus a 7-day productivity series and the team workload', async () => {
    const today = new Date();
    const { service } = build([{ updatedAt: today }, { updatedAt: today }, { updatedAt: new Date(Date.now() - 2 * DAY) }]);

    const stats = await service.getDashboardStats('c1', 'u1');

    expect(stats).toMatchObject({ totalTasks: 3, completedTasks: 3, overdueTasks: 3, activeProjects: 2 });
    expect(stats.productivity).toHaveLength(7);
    expect(stats.productivity.map((d) => d.date)).toEqual([...stats.productivity.map((d) => d.date)].sort());
    expect(stats.productivity.at(-1)).toEqual({ date: today.toISOString().slice(0, 10), count: 2 });
    expect(stats.productivity.reduce((sum, d) => sum + d.count, 0)).toBe(3);
    expect(stats.teamWorkload).toEqual([{ id: 'u1', name: 'Ana', avatarUrl: null, _count: { assignedTasks: 4 } }]);
  });

  it('fills days without completions with zero', async () => {
    const { service } = build([]);

    const stats = await service.getDashboardStats('c1', 'u1');

    expect(stats.productivity.every((d) => d.count === 0)).toBe(true);
  });

  it('refuses users that are not members of the company', async () => {
    const { service, prisma } = build([]);
    prisma.userCompany.findFirst.mockResolvedValue(null);

    await expect(service.getDashboardStats('c1', 'intruso')).rejects.toThrow('Sem acesso');
  });
});

// ─── remove (v3.16.2) ─────────────────────────────────────────────────────────

const buildRemove = (membership: any) => {
  const order: string[] = [];
  const whereByModel: Record<string, any> = {};
  const txMethod = (model: string, op: string) =>
    jest.fn((args: any) => {
      order.push(`${model}.${op}`);
      whereByModel[`${model}.${op}`] = args?.where;
      return Promise.resolve(op === 'deleteMany' ? { count: 1 } : { id: 'c1' });
    });
  const tx: any = new Proxy({}, { get: (_t, model: string) => ({ deleteMany: txMethod(model, 'deleteMany'), delete: txMethod(model, 'delete') }) });

  const prisma: any = {
    userCompany: {
      findFirst: jest.fn().mockResolvedValue(membership),
      count: jest.fn(async ({ where }: any) => (where?.userId ? 2 : 3)), // dono tem outra empresa; empresa tem 3 membros
    },
    company: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', name: 'codeStage' }) },
    project: { findMany: jest.fn().mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]) },
    team: { findMany: jest.fn().mockResolvedValue([{ id: 'tm1' }]) },
    aiConversation: { findMany: jest.fn().mockResolvedValue([{ id: 'conv1' }]) },
    insight: { findMany: jest.fn().mockResolvedValue([]) },
    task: { findMany: jest.fn().mockResolvedValue([{ id: 't1' }]) },
    comment: { findMany: jest.fn().mockResolvedValue([{ id: 'cm1' }]) },
    $transaction: jest.fn((fn: any) => fn(tx)),
  };
  return { service: new CompaniesService(prisma), prisma, order, whereByModel };
};

describe('CompaniesService.remove', () => {
  it('somente o OWNER pode excluir (ADMIN também é barrado)', async () => {
    const { service, prisma } = buildRemove(null); // findFirst filtra role OWNER; null = não é dono
    await expect(service.remove('c1', 'u-admin')).rejects.toThrow('Só o dono da empresa pode excluí-la');
    expect(prisma.$transaction).not.toHaveBeenCalled();
    // a query é restrita a OWNER, então um ADMIN não passa
    expect(prisma.userCompany.findFirst.mock.calls[0][0].where.role).toBe('OWNER');
  });

  it('remove em ordem folha→raiz e termina pela empresa', async () => {
    const { service, order } = buildRemove({ id: 'm1' });
    const res = await service.remove('c1', 'u-dono');

    expect(res).toEqual({ deleted: true, name: 'codeStage', projects: 2, tasks: 1, members: 3 });
    expect(order.at(-1)).toBe('company.delete');
    const idx = (m: string) => order.indexOf(m);
    expect(idx('mention.deleteMany')).toBeLessThan(idx('comment.deleteMany'));
    expect(idx('comment.deleteMany')).toBeLessThan(idx('task.deleteMany'));
    expect(idx('task.deleteMany')).toBeLessThan(idx('project.deleteMany'));
    expect(idx('project.deleteMany')).toBeLessThan(idx('team.deleteMany'));
    expect(idx('userCompany.deleteMany')).toBeLessThan(idx('company.delete'));
    // tudo que tem FK para company foi tratado explicitamente, sem reliance em cascade
    for (const m of ['companyInvite', 'taskTemplate', 'aiConversation', 'insight', 'sprint', 'attachment', 'timeEntry', 'taskApproval']) {
      expect(order).toContain(`${m}.deleteMany`);
    }
  });

  it('apaga notificações e atividades da empresa (tabelas sem FK para company)', async () => {
    const { service, whereByModel } = buildRemove({ id: 'm1' });
    await service.remove('c1', 'u-dono');

    const notif = whereByModel['notification.deleteMany'];
    expect(notif.entityId.in).toEqual(expect.arrayContaining(['t1', 'p1', 'cm1']));
    expect(notif.userId).toBeUndefined(); // não é "notificações do dono": é tudo que aponta para a empresa
    const activity = whereByModel['activity.deleteMany'];
    expect(activity.OR[0].taskId.in).toEqual(['t1']);
  });

  it('não apaga telemetria nem custo de IA (instrumento do fundador sobrevive)', async () => {
    const { service, order } = buildRemove({ id: 'm1' });
    await service.remove('c1', 'u-dono');

    for (const m of ['aiUsageLog', 'productEvent', 'errorLog']) {
      expect(order.filter((o) => o.startsWith(m))).toEqual([]);
    }
  });

  it('404 se a empresa não existe, mesmo para OWNER de outra', async () => {
    const { service, prisma } = buildRemove({ id: 'm1' });
    prisma.company.findUnique.mockResolvedValue(null);
    await expect(service.remove('c-fantasma', 'u-dono')).rejects.toThrow('Empresa não encontrada');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('bloqueia excluir a última empresa do usuário (D1)', async () => {
    const { service, prisma } = buildRemove({ id: 'm1' });
    prisma.userCompany.count.mockImplementation(async ({ where }: any) => (where?.userId ? 1 : 3));

    await expect(service.remove('c1', 'u-dono')).rejects.toThrow('não pode excluir sua última empresa');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
