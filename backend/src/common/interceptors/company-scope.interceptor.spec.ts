import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { of } from 'rxjs';
import { CompanyScopeInterceptor } from './company-scope.interceptor';

const ctxWith = (req: any) =>
  ({ switchToHttp: () => ({ getRequest: () => req }) }) as unknown as ExecutionContext;

describe('CompanyScopeInterceptor (Fase 3)', () => {
  const i = new CompanyScopeInterceptor();
  const next = { handle: () => of('ok') } as any;

  it('deixa passar rota pública (sem user)', async () => {
    const res = await i.intercept(ctxWith({ query: { companyId: 'any' } }), next).toPromise();
    expect(res).toBe('ok');
  });

  it('deixa passar companyId de empresa do usuário', async () => {
    const req = { user: { companies: [{ companyId: 'a' }] }, query: { companyId: 'a' }, body: {} };
    expect(await i.intercept(ctxWith(req), next).toPromise()).toBe('ok');
  });

  it('403 para companyId de empresa onde o usuário não está (query)', async () => {
    const req = { user: { companies: [{ companyId: 'a' }] }, query: { companyId: 'b' }, body: {} };
    expect(() => i.intercept(ctxWith(req), next)).toThrow(ForbiddenException);
  });

  it('403 também para companyId no body (POST reports/export por exemplo)', async () => {
    const req = { user: { companies: [{ companyId: 'a' }] }, query: {}, body: { companyId: 'b' } };
    expect(() => i.intercept(ctxWith(req), next)).toThrow(/não é membro/);
  });

  it('sem companyId alegado não interfere (endpoints por projectId/taskId ficam com os checks próprios)', async () => {
    const req = { user: { companies: [{ companyId: 'a' }] }, query: {}, body: { title: 'x' } };
    expect(await i.intercept(ctxWith(req), next).toPromise()).toBe('ok');
  });
});
