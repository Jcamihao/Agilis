import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * v3.17.0: a tela Assistente IA saiu do produto (plano empresa-ativa, Fase 2).
 * O AiService sobrevive só com a medição de custo, que é instrumento do fundador
 * independente de tela: a agregação de `ai_usage_logs` consumida por GET /ai/usage.
 * O cliente Selah continua vivo no módulo porque o Workload usa a redistribuição
 * de carga (`SelahAiClientService.workloadRedistribution`) diretamente.
 */
@Injectable()
export class AiService {
  constructor(private readonly prisma: PrismaService) {}

  // Uso agregado por mês para o fundador decidir franquia/preço de IA (admin da empresa).
  async getUsage(companyId: string, userId: string, months = 3) {
    const membership = await this.prisma.userCompany.findFirst({
      where: { companyId, userId, role: { in: ['OWNER', 'ADMIN'] } },
    });
    if (!membership) throw new ForbiddenException('Apenas admins podem ver o uso de IA');

    const from = new Date();
    from.setMonth(from.getMonth() - (months - 1), 1);
    from.setHours(0, 0, 0, 0);

    const logs = await this.prisma.aiUsageLog.findMany({
      where: { companyId, createdAt: { gte: from } },
      select: { feature: true, requestChars: true, responseChars: true, createdAt: true },
    });

    const byMonth = new Map<string, { calls: number; byFeature: Record<string, number>; requestChars: number; responseChars: number }>();
    for (const log of logs) {
      const key = `${log.createdAt.getFullYear()}-${String(log.createdAt.getMonth() + 1).padStart(2, '0')}`;
      const m = byMonth.get(key) ?? { calls: 0, byFeature: {}, requestChars: 0, responseChars: 0 };
      m.calls += 1;
      m.byFeature[log.feature] = (m.byFeature[log.feature] ?? 0) + 1;
      m.requestChars += log.requestChars;
      m.responseChars += log.responseChars;
      byMonth.set(key, m);
    }

    return {
      estimatedTokensPerChar: 0.25,
      months: [...byMonth.entries()].map(([month, m]) => ({
        month,
        ...m,
        estimatedTokens: Math.round((m.requestChars + m.responseChars) * 0.25),
      })),
    };
  }
}
