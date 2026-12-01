import { PrismaService } from '../prisma/prisma.service';

/**
 * Fase 6 (Modo Geral): as telas de dados (D3) pedem leitura SEM `companyId` quando o
 * usuário está em Geral — o escopo agregado é sempre calculado AQUI, a partir das
 * adesões no banco, nunca de uma lista que o cliente mande. É o que garante que nada
 * de empresa onde o usuário não é membro aparece (critério de pronto da fase).
 */
export async function memberCompanyIds(prisma: PrismaService, userId: string): Promise<string[]> {
  const memberships = await prisma.userCompany.findMany({
    where: { userId },
    select: { companyId: true },
  });
  return memberships.map((m) => m.companyId);
}
