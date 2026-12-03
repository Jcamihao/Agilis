/**
 * Empresa ativa por navegador (D2 do plano empresa-ativa): `localStorage`, chave por
 * usuário, sem coluna no banco. Lido em três lugares — `AuthService.currentCompanyId`,
 * `ActiveCompanyService` (UI) e o interceptor que manda `X-Company-Id` — então a
 * leitura/escrita ficam aqui para os três nunca divergirem.
 */
const KEY = (userId: string) => `agilis_active_company:${userId}`;

export function readActiveCompanyId(userId: string | undefined | null): string | null {
  if (!userId) return null;
  return localStorage.getItem(KEY(userId));
}

export function writeActiveCompanyId(userId: string | undefined | null, companyId: string) {
  if (userId) localStorage.setItem(KEY(userId), companyId);
}

export function clearActiveCompanyId(userId: string | undefined | null, companyId?: string) {
  if (!userId) return;
  if (companyId && localStorage.getItem(KEY(userId)) !== companyId) return;
  localStorage.removeItem(KEY(userId));
}
