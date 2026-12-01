import { Component, EventEmitter, Output, inject, signal } from '@angular/core';
import { ActiveCompanyService } from '../../../core/services/active-company.service';
/**
 * Filtro por empresa (Fase 6 — Modo Geral). Só aparece em Geral; escolher uma empresa
 * ali isola aquela empresa na tela (o valor vai como `companyId` na query e o backend
 * confere adesão — nada de empresa alheia). Fora de Geral, o componente não renderiza
 * nada: telas funcionam exatamente como antes.
 */
@Component({
  selector: 'app-company-filter',
  standalone: true,
  template: `
    @if (active.general()) {
      <div class="flex items-center gap-2">
        <label class="text-[11px] font-semibold uppercase tracking-wider" style="color: rgb(var(--c-500));">Empresa</label>
        <select (change)="pick($any($event.target).value || undefined)"
                class="text-[13px] font-medium px-2 py-1.5 rounded-lg outline-none"
                style="background: rgb(var(--c-border) / 0.05); border: 1px solid rgb(var(--c-border) / 0.12); color: rgb(var(--c-text)); max-width: 200px;">
          <option value="">Todas as empresas</option>
          @for (uc of active.list(); track uc.companyId) {
            <option [value]="uc.companyId" [selected]="selected() === uc.companyId">{{ uc.company.name }}</option>
          }
        </select>
      </div>
    }
  `,
})
export class CompanyFilterComponent {
  readonly active = inject(ActiveCompanyService);
  @Output() readonly change = new EventEmitter<string | undefined>();

  readonly selected = signal<string | undefined>(undefined);

  pick(companyId: string | undefined) {
    this.selected.set(companyId);
    this.change.emit(companyId);
  }
}
