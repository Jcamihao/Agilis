import { HttpInterceptorFn } from '@angular/common/http';
import { readActiveCompanyId } from '../active-company-storage';

/**
 * Fase 3 no front (Fase 5 do plano): toda chamada à API declara a empresa ativa pelo
 * cabeçalho X-Company-Id; o backend confere a adesão e responde 403 se for empresa
 * alheia. Sem chave no storage (usuário que nunca trocou) nada é enviado — o backend
 * mantém companies[0] como padrão.
 */
export const companyHeaderInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url.includes('/auth/login')) return next(req);
  let userId: string | undefined;
  try { userId = JSON.parse(localStorage.getItem('agilis_user') ?? '')?.id; } catch { /* sem sessão */ }
  const saved = readActiveCompanyId(userId);
  // 'ALL' é o Modo Geral: cabeçalho nenhum (as leituras agregadas omitem companyId;
  // criações em Geral mandam a empresa escolhida no formulário — D4).
  if (!saved || saved === 'ALL') return next(req);
  return next(req.clone({ setHeaders: { 'X-Company-Id': saved } }));
};
