import { BadRequestException } from '@nestjs/common';
import { TasksService } from './tasks.service';

/**
 * Kanban da equipe (Fase 9, D17): o escopo nunca vem do cliente — sem companyId o
 * serviço resolve pelas adesões; com companyId, a adesão é conferida. Status inválido
 * morre antes de tocar o banco.
 */
describe('TasksService.findCompanyColumn (Fase 9)', () => {
  const build = (memberIds = ['a', 'b']) => {
    const findMany = jest.fn().mockResolvedValue([]);
    const count = jest.fn().mockResolvedValue(0);
    const findFirst = jest.fn().mockResolvedValue({ companyId: 'a' });
    const prisma: any = {
      task: { findMany, count },
      userCompany: {
        findMany: jest.fn().mockResolvedValue(memberIds.map((companyId) => ({ companyId }))),
        findFirst,
      },
    };
    return { service: new TasksService(prisma, { emit: jest.fn() } as any, {} as any), findMany, findFirst };
  };

  it('sem companyId agrega as adesões do banco', async () => {
    const { service, findMany } = build();
    await service.findCompanyColumn('u1', 'BACKLOG', {});
    expect(findMany.mock.calls[0][0].where.project.companyId.in).toEqual(['a', 'b']);
  });

  it('com companyId confere a adesão antes de consultar', async () => {
    const { service, findFirst, findMany } = build();
    await service.findCompanyColumn('u1', 'TESTING', { companyId: 'a' });
    expect(findFirst).toHaveBeenCalledWith({ where: { companyId: 'a', userId: 'u1' } });
    expect(findMany.mock.calls[0][0].where.project.companyId.in).toEqual(['a']);
  });

  it('status que não existe no enum = 400 sem tocar o banco', async () => {
    const { service, findMany } = build();
    await expect(service.findCompanyColumn('u1', 'NAO_EXISTE', {}))
      .rejects.toBeInstanceOf(BadRequestException);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('filtros de projeto/equipe/responsável/prioridade vão para o where', async () => {
    const { service, findMany } = build();
    await service.findCompanyColumn('u1', 'IN_PROGRESS', { projectId: 'p', teamId: 't', assigneeId: 'u2', priority: 'HIGH' });
    const w = findMany.mock.calls[0][0].where;
    expect(w.project.id).toBe('p');
    expect(w.project.teamId).toBe('t');
    expect(w.assigneeId).toBe('u2');
    expect(w.priority).toBe('HIGH');
  });

  it('tamanho da página tem teto (page hostil não vira varredura)', async () => {
    const { service, findMany } = build();
    await service.findCompanyColumn('u1', 'DONE', { page: 3, size: 5000 });
    const arg = findMany.mock.calls[0][0];
    expect(arg.take).toBe(100);
    expect(arg.skip).toBe(300);
  });
});
