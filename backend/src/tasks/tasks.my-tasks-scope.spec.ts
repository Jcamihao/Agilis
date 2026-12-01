import { TasksService } from './tasks.service';

/**
 * Fase 6 (Modo Geral): sem companyId, Minhas Tarefas agrega SOMENTE as empresas onde o
 * usuário está (adesões lidas do banco) e entrega a empresa no payload para a etiqueta.
 */
describe('TasksService.findMyTasks — escopo Geral (Fase 6)', () => {
  const build = (companyIds: string[]) => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma: any = {
      task: { findMany },
      userCompany: { findMany: jest.fn().mockResolvedValue(companyIds.map((companyId) => ({ companyId }))) },
    };
    return { service: new TasksService(prisma, { emit: jest.fn() } as any, {} as any), findMany };
  };

  it('sem companyId agrega as empresas do usuário (in), nunca lista do cliente', async () => {
    const { service, findMany } = build(['a', 'b']);
    await service.findMyTasks('u1');
    const arg = findMany.mock.calls[0][0];
    expect(arg.where.project.companyId.in).toEqual(['a', 'b']);
    expect(arg.include.project.select.company).toBeDefined(); // etiqueta via payload
  });

  it('com companyId usa só aquela empresa (interceptor já conferiu adesão)', async () => {
    const { service, findMany } = build(['a', 'b']);
    await service.findMyTasks('u1', 'a');
    const arg = findMany.mock.calls[0][0];
    expect(arg.where.project.companyId.in).toEqual(['a']);
  });

  it('usuário sem empresa consulta in:vazio (nada vaza, não cai em tabela aberta)', async () => {
    const { service, findMany } = build([]);
    await service.findMyTasks('u1');
    expect(findMany.mock.calls[0][0].where.project.companyId.in).toEqual([]);
  });
});
