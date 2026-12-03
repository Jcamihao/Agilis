import { Injectable, computed, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { UserCompany } from '../models';
import { readActiveCompanyId, writeActiveCompanyId, clearActiveCompanyId } from '../active-company-storage';

/**
 * Empresa ativa da sessão (Fase 5). O estado mora no storage (D2) e a fonte única de
 * verdade para os componentes continua sendo `auth.currentCompanyId()`, que já lê
 * daqui — este serviço é a fachada da UI: lista de empresas, nome atual, trocar,
 * "em uso". Valor `ALL` (Geral) entra na Fase 6; na listagem do switch aparece
 * desabilitado até lá.
 */
@Injectable({ providedIn: 'root' })
export class ActiveCompanyService {
  private readonly auth = inject(AuthService);

  /** Modo Geral (Fase 6): todas as empresas, itens etiquetados, telas de gestão travadas. */
  readonly rawId = computed(() => {
    const saved = readActiveCompanyId(this.auth.user()?.id);
    if (saved === 'ALL') return 'ALL';
    if (saved && this.list().some((c) => c.companyId === saved)) return saved;
    return null;
  });
  readonly general = computed(() => this.rawId() === 'ALL');

  readonly list = computed<UserCompany[]>(() => this.auth.user()?.companies ?? []);
  readonly id = this.auth.currentCompanyId;
  readonly current = computed(() => this.list().find((c) => c.companyId === this.id()));
  readonly name = computed(() => (this.general() ? 'Geral' : this.current()?.company?.name));

  isCurrent(companyId: string) {
    return this.id() === companyId;
  }

  /**
   * Troca a empresa ativa. `reload` recarrega a aplicação inteira — é assim que
   * "a troca recarrega as telas" (critério de pronto da fase) vale para as 15
   * telas que leem empresa no ngOnInit, sem cada uma assinar o signal.
   */
  set(companyId: string, opts: { reload?: boolean } = {}) {
    if (companyId !== 'ALL' && !this.list().some((c) => c.companyId === companyId)) return;
    writeActiveCompanyId(this.auth.user()?.id, companyId);
    if (opts.reload) window.location.reload();
  }

  /** Ao excluir a empresa ativa (D5): limpa a chave — currentCompanyId cai na próxima. */
  forget(companyId: string) {
    clearActiveCompanyId(this.auth.user()?.id, companyId);
  }
}
