import { Component, OnChanges, OnInit, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MlApiService, MlForecast } from '../../../core/services/ml-api.service';
import { TASK_STATUS_CONFIG } from '../../../core/models';

/**
 * Cartões de gargalo e de risco (Fase 14 do plano) — Dashboard e página de Insights
 * mostram a mesma peça. Regra do plano: nenhum número sem origem; cada cartão carrega
 * o "por quê", o tamanho da amostra e a data do cálculo. Sem dados suficientes o
 * cartão diz isso em vez de inventar probabilidade.
 */
@Component({
  selector: 'app-ml-cards',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (data(); as f) {
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- Gargalo -->
        <div class="ag-card p-5">
          <div class="flex items-center gap-2 mb-3">
            <span class="material-symbols-rounded text-amber-500">warning</span>
            <h3 class="font-semibold text-[--text-primary]">Gargalo agora</h3>
            @if (f.mode === 'baseline' && f.reason === 'insufficient_data') {
              <span class="ml-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-50 text-amber-600">estatística</span>
            }
          </div>
          @if (f.bottleneck; as b) {
            <p class="text-sm font-semibold text-[--text-primary]">{{ bottleneckTitle(b) }}</p>
            <p class="text-xs text-[--text-secondary] mt-1">{{ b.evidence }}</p>
            <p class="text-xs text-[--text-tertiary] mt-2"><span class="font-semibold">Por quê:</span> {{ b.probableCause }}</p>
          } @else {
            <p class="text-sm text-[--text-tertiary]">Nenhum acúmulo evidente nas colunas, pessoas ou filas paradas.</p>
          }
          <p class="text-[10px] text-[--text-tertiary] mt-3">amostra: {{ f.sampleSize }} tarefa(s) com desfecho · calculado {{ dateLabel }}</p>
        </div>

        <!-- Risco de atraso -->
        <div class="ag-card p-5">
          <div class="flex items-center gap-2 mb-3">
            <span class="material-symbols-rounded text-red-500">trending_up</span>
            <h3 class="font-semibold text-[--text-primary]">Risco de atraso</h3>
            <span class="ml-auto text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md"
                  [class]="f.mode === 'model' ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'">{{ modeLabel(f) }}</span>
          </div>
          @if (topRisks(f).length) {
            <ul class="space-y-2">
              @for (r of topRisks(f); track r.taskId) {
                <li class="flex items-start gap-2">
                  <span class="text-xs font-bold w-10 text-right flex-shrink-0"
                        [class]="r.probability >= 0.6 ? 'text-red-600' : 'text-amber-600'">{{ (r.probability * 100) | number:'1.0-0' }}%</span>
                  <div class="min-w-0">
                    <p class="text-xs font-medium text-[--text-primary] truncate">{{ r.title }}</p>
                    @if (r.factors.length) {
                      <p class="text-[10px] text-[--text-tertiary]">{{ factorsLabel(r) }}</p>
                    }
                  </div>
                </li>
              }
            </ul>
          } @else {
            <p class="text-sm text-[--text-tertiary]">
              {{ f.reason === 'insufficient_data'
                 ? 'Sem tarefas vivas com prazo para prever.'
                 : (f.baseline?.risks?.length ? '' : 'Nada em risco no radar — nenhuma tarefa viva com prazo.') }}
            </p>
            @if (f.detail) {
              <p class="text-xs text-[--text-tertiary] mt-2">{{ f.detail }}</p>
            }
          }
          <p class="text-[10px] text-[--text-tertiary] mt-3">amostra: {{ f.sampleSize }} tarefa(s) com desfecho · calculado {{ dateLabel }}</p>
        </div>
      </div>
    } @else if (!loading()) {
      <p class="text-sm text-[--text-tertiary]">Sem dados de previsão para esta seleção.</p>
    }
  `,
})
export class MlCardsComponent implements OnInit, OnChanges {
  private readonly ml = inject(MlApiService);
  /** Empresa do filtro (Modo Geral); undefined = somando as empresas do usuário. */
  readonly companyId = input<string | undefined>(undefined);

  data = signal<MlForecast | null>(null);
  loading = signal(true);

  ngOnInit(): void { this.reload(); }
  ngOnChanges(): void { this.reload(); } // filtro de empresa no Modo Geral troca o input

  reload(): void {
    this.loading.set(true);
    this.ml.getForecast(this.companyId()).subscribe({
      next: (f) => { this.data.set(f); this.loading.set(false); },
      error: () => { this.data.set(null); this.loading.set(false); },
    });
  }

  get dateLabel(): string {
    const iso = this.data()?.evaluatedAt;
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  topRisks(f: MlForecast) {
    return (f.risks ?? f.baseline?.risks ?? []).slice(0, 4);
  }

  modeLabel(f: MlForecast): string {
    if (f.mode === 'model') return f.evaluation?.beatsBaseline ? 'modelo (bate o baseline)' : 'modelo (vs. baseline registrado)';
    if (f.mode === 'selah') return 'Selah IA';
    return f.reason === 'insufficient_data' ? 'baseline (dados insuficientes p/ modelo)' : 'baseline';
  }

  factorsLabel(r: { factors: { name: string; direction: string }[] }): string {
    return r.factors.map((f) => `${f.name.replace(/_/g, ' ')} ${f.direction}`).join(' · ');
  }

  bottleneckTitle(b: { kind: string; name: string }): string {
    if (b.kind === 'pessoa') return `Pessoa concentrada: ${b.name}`;
    if (b.kind === 'coluna_parada') return 'Fila parada (7+ dias sem movimento)';
    const label = (TASK_STATUS_CONFIG as Record<string, { label: string }>)[b.name]?.label ?? b.name;
    return `Coluna cheia: ${label}`;
  }
}
