import { ForbiddenException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

const build = () => {
  const user = {
    id: 'u1',
    name: 'Ana',
    email: 'a@x.com',
    avatarUrl: null,
    tokensInvalidBefore: null,
    companies: [
      { companyId: 'empresa-a', role: 'OWNER', company: { id: 'empresa-a', name: 'A' } },
      { companyId: 'empresa-b', role: 'MEMBER', company: { id: 'empresa-b', name: 'B' } },
    ],
  };
  const prisma = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
  const redis = { isBlacklisted: jest.fn().mockResolvedValue(false) };
  const config = { get: () => 'segredo-de-teste' };
  return { strategy: new JwtStrategy(config as any, prisma as any, redis as any) };
};

const req = (headers: any) => ({ headers }) as any;

describe('JwtStrategy — empresa ativa via X-Company-Id (Fase 3)', () => {
  it('sem cabeçalho mantém a primeira empresa (comportamento histórico)', async () => {
    const { strategy } = build();
    const res = await strategy.validate(req({}), { sub: 'u1', email: 'a@x.com' });
    expect(res.companyId).toBe('empresa-a');
    expect(res.userId).toBe('u1');
  });

  it('cabeçalho de empresa própria define a empresa ativa', async () => {
    const { strategy } = build();
    const res = await strategy.validate(req({ 'x-company-id': 'empresa-b' }), { sub: 'u1', email: 'a@x.com' });
    expect(res.companyId).toBe('empresa-b');
  });

  it('cabeçalho forjado de empresa alheia derruba com 403 (identidade segue do token)', async () => {
    const { strategy } = build();
    await expect(strategy.validate(req({ 'x-company-id': 'empresa-de-terceiros' }), { sub: 'u1', email: 'a@x.com' }))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('cabeçalho repetido aceita a lista (membership vem do banco, não do cabeçalho)', async () => {
    const { strategy } = build();
    const res = await strategy.validate(req({ 'x-company-id': ['empresa-b', 'empresa-b'] }), { sub: 'u1', email: 'a@x.com' });
    // array (cabeçalho duplicado) não é string válida → cai no padrão companies[0], nunca na alegada
    expect(res.companyId).toBe('empresa-a');
  });
});
