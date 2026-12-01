import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ActiveCompanyService } from './services/active-company.service';
import { ToastService } from './services/toast.service';

/**
 * D3 (Fase 6): telas de gestão (Membros, Equipes, Convites, Aprovações, Carga de
 * Trabalho, Insights) exigem uma empresa específica — não existe "gerenciar todas".
 * Em Geral a rota é bloqueada com um aviso que diz o que fazer.
 */
export const companyRequiredGuard: CanActivateFn = () => {
  const active = inject(ActiveCompanyService);
  const toast = inject(ToastService);
  const router = inject(Router);
  if (!active.general()) return true;
  toast.info('Escolha uma empresa no topo para abrir esta tela de gestão');
  return router.createUrlTree(['/dashboard']);
};
