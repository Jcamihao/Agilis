import { TasksService } from './tasks.service';

/**
 * D18 no backend (2026-12-03): no PATCH /tasks/:id/move — OWNER/ADMIN movem tudo;
 * MEMBER só tarefas em que é responsável ou criou. O endpoint é compartilhado entre
 * o Kanban da equipe e o Kanban do projeto; a regra é a mesma dos dois lados.
 */
describe('TasksService.moveTask — permissão D18', () => {
  const build = (opts: {
    membership: { role: string } | null;
    task?: Record<string, unknown>;
  }) => {
    const task = opts.task ?? {
      id: 't1',
      status: 'BACKLOG',
      assigneeId: 'dono-da-tarefa',
      creatorId: 'quem-criou',
      projectId: 'p1',
      project: { companyId: 'c1' },
    };
    const update = jest.fn().mockResolvedValue(task);
    const prisma: any = {
      task: { findUnique: jest.fn().mockResolvedValue(task), update },
      userCompany: { findFirst: jest.fn().mockResolvedValue(opts.membership) },
      activity: { create: jest.fn().mockResolvedValue({}) },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u', name: 'u', email: 'u@x' }) },
    };
    const service = new TasksService(prisma, { emit: jest.fn() } as any, { del: jest.fn().mockResolvedValue(1) } as any);
    return { service, update };
  };

  const dto = { status: 'IN_PROGRESS' as any, position: 1 };

  it('MEMBER em tarefa alheia: 403 com mensagem própria e NADA é gravado', async () => {
    const { service, update } = build({ membership: { role: 'MEMBER' } });
    await expect(service.moveTask('t1', dto, 'intruso')).rejects.toThrow('Você só pode mover tarefas que são suas ou que você criou');
    expect(update).not.toHaveBeenCalled();
  });

  it('MEMBER responsável: deixa mover', async () => {
    const { service, update } = build({ membership: { role: 'MEMBER' } });
    await service.moveTask('t1', dto, 'dono-da-tarefa');
    expect(update).toHaveBeenCalled();
  });

  it('MEMBER criador (sem ser responsável): deixa mover', async () => {
    const { service, update } = build({ membership: { role: 'MEMBER' } });
    await service.moveTask('t1', dto, 'quem-criou');
    expect(update).toHaveBeenCalled();
  });

  it('OWNER/ADMIN movem tarefa alheia (o travamento não os alcança)', async () => {
    for (const role of ['OWNER', 'ADMIN']) {
      const { service, update } = build({ membership: { role } });
      await service.moveTask('t1', dto, 'intruso');
      expect(update).toHaveBeenCalled();
    }
  });

  it('não-membro da empresa: 403 de acesso (mensagem de sempre, antes da regra D18)', async () => {
    const { service, update } = build({ membership: null });
    await expect(service.moveTask('t1', dto, 'estranho')).rejects.toThrow('Sem acesso a esta tarefa');
    expect(update).not.toHaveBeenCalled();
  });

  it('tarefa sem responsável criada por outro: MEMBER não move (null não casa com userId)', async () => {
    const { service, update } = build({
      membership: { role: 'MEMBER' },
      task: { id: 't2', status: 'BACKLOG', assigneeId: null, creatorId: 'outro', projectId: 'p1', project: { companyId: 'c1' } },
    });
    await expect(service.moveTask('t2', dto, 'u9')).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
});
