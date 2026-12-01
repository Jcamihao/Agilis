import { AiService } from './ai.service';

// v3.17.0: chat/summarize/action-plan/bottlenecks/strategic-brief saíram com a tela
// Assistente IA. O serviço é só a medição de custo; as interações com o Selah têm
// cobertura própria em selah-ai-client.service.spec.ts e no workload.service.spec.ts.

const buildPrisma = (overrides: Record<string, any> = {}) =>
  ({
    userCompany: { findFirst: jest.fn().mockResolvedValue({ role: 'OWNER' }) },
    aiUsageLog: { findMany: jest.fn().mockResolvedValue([]) },
    ...overrides,
  }) as any;

describe('Medição de custo de IA (GET /ai/usage)', () => {
  it('aggregates by month with per-feature counts and estimated tokens', async () => {
    const now = new Date();
    const prisma = buildPrisma({
      aiUsageLog: {
        findMany: jest.fn().mockResolvedValue([
          { feature: 'chat', requestChars: 1000, responseChars: 400, createdAt: now },
          { feature: 'chat', requestChars: 100, responseChars: 100, createdAt: now },
          { feature: 'strategic-brief', requestChars: 2000, responseChars: 800, createdAt: now },
        ]),
      },
    });

    const res = await new AiService(prisma).getUsage('c-1', 'u-1');

    const month = res.months[0];
    expect(month.calls).toBe(3);
    expect(month.byFeature).toEqual({ chat: 2, 'strategic-brief': 1 });
    expect(month.estimatedTokens).toBe(Math.round((1000 + 400 + 100 + 100 + 2000 + 800) * 0.25));
  });

  it('blocks non-admins', async () => {
    const prisma = buildPrisma({ userCompany: { findFirst: jest.fn().mockResolvedValue(null) } });
    await expect(new AiService(prisma).getUsage('c-1', 'u-x')).rejects.toThrow(/Apenas admins/);
  });
});
