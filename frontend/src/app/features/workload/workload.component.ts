import {
  Component, OnInit, signal, inject, computed,
  ChangeDetectionStrategy, ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MlApiService, MlForecast } from '../../core/services/ml-api.service';
import { FormsModule } from '@angular/forms';
import { WorkloadService, WorkloadOverview, MemberWorkload } from '../../core/services/workload.service';
import { ProjectsService } from '../../core/services/projects.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';
import { Project } from '../../core/models';
import { initials } from '../../core/utils/format';

@Component({
  selector: 'ag-workload',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  templateUrl: './workload.component.html',
  styleUrls: ['./workload.component.scss'],
})
export class WorkloadComponent implements OnInit {
  private readonly svc      = inject(WorkloadService);
  private readonly projSvc  = inject(ProjectsService);
  private readonly toast    = inject(ToastService);
  private readonly auth     = inject(AuthService);
  private readonly cdr      = inject(ChangeDetectorRef);
  private readonly ml       = inject(MlApiService);

  // Previsão de carga 14d por pessoa (Fase 14): vem do /ml/forecast e aparece no
  // heatmap numa coluna tracejada — previsão tem tom distinto do realizado (plano).
  readonly forecast14 = signal<MlForecast['loadForecast14d']>([]);

  loading     = signal(true);
  suggesting  = signal(false);
  overview    = signal<WorkloadOverview | null>(null);
  projects    = signal<Project[]>([]);
  filterProjectId = signal<string>('');
  suggestion  = signal<string>('');
  showSuggestion = signal(false);
  // '' = janela padrão (começa hoje). Setas da UI deslocam a grade de 14 dias de 7 em 7 dias.
  weekStart   = signal<string>('');

  readonly members   = computed(() => this.overview()?.members ?? []);
  readonly visibleDays = computed(() => this.members()[0]?.dailyLoad ?? []);

  // Faixa exibida no cabeçalho do heatmap ("9 – 22 nov"), e se é a janela de hoje.
  readonly weekRange = computed(() => {
    const ws = this.overview()?.weekStart;
    if (!ws) return '';
    const a = new Date(ws + 'T00:00:00');
    const b = new Date(a); b.setDate(b.getDate() + 13);
    const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
    return `${fmt(a)} – ${fmt(b)}`;
  });
  readonly isCurrentWeek = computed(
    () => !this.overview()?.weekStart || this.overview()!.weekStart === WorkloadComponent.toIso(new Date()),
  );

  // 14 days header
  readonly dayHeaders = computed(() =>
    (this.members()[0]?.dailyLoad ?? []).map(d => ({
      date: d.date,
      label: new Date(d.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric' }),
      isToday: d.date === new Date().toISOString().slice(0, 10),
      isWeekend: [0, 6].includes(new Date(d.date + 'T12:00:00').getDay()),
    }))
  );

  ngOnInit() {
    const cid = this.auth.currentCompanyId();
    if (cid) {
      this.projSvc.getAll(cid).subscribe({ next: (p: any) => this.projects.set(p?.data ?? p ?? []) });
    }
    this.load();
    this.ml.getForecast().subscribe({
      next: (f) => { this.forecast14.set(f.loadForecast14d ?? []); this.cdr.markForCheck(); },
      error: () => undefined, // sem previsão segue o heatmap realizado sozinho
    });
  }

  forecastOf(name: string) {
    return this.forecast14().find((f) => f.name === name) ?? null;
  }

  load() {
    this.loading.set(true);
    this.svc.get(this.filterProjectId() || undefined, this.weekStart() || undefined).subscribe({
      next: (res: any) => {
        this.overview.set(res?.data ?? res);
        this.loading.set(false);
        this.cdr.markForCheck();
      },
      error: () => { this.loading.set(false); this.cdr.markForCheck(); },
    });
  }

  suggest() {
    this.suggesting.set(true);
    this.svc.suggest().subscribe({
      next: (res: any) => {
        const r = res?.data ?? res;
        this.suggestion.set(r.suggestion);
        this.showSuggestion.set(true);
        this.suggesting.set(false);
        this.cdr.markForCheck();
      },
      error: () => { this.suggesting.set(false); this.toast.error('IA indisponível'); },
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  shiftWeek(delta: number) {
    const base = new Date((this.overview()?.weekStart ?? WorkloadComponent.toIso(new Date())) + 'T00:00:00');
    base.setDate(base.getDate() + delta * 7);
    this.weekStart.set(WorkloadComponent.toIso(base));
    this.load();
  }

  goToday() {
    this.weekStart.set('');
    this.load();
  }

  private static toIso(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  statusConfig(s: MemberWorkload['status']): { label: string; color: string; bg: string; barColor: string } {
    // Roles/theme vars so the badges and bars repaint in dark; hues stay semantic.
    const map = {
      idle:       { label: 'Disponível',    color: 'rgb(var(--c-500))',            bg: 'rgb(var(--c-100))',                   barColor: 'rgb(var(--c-300))' },
      balanced:   { label: 'Equilibrado',   color: 'rgb(var(--f-success))',        bg: 'rgb(var(--f-success) / 0.12)',        barColor: 'rgb(var(--f-success))' },
      busy:       { label: 'Ocupado',       color: 'rgb(var(--f-warning))',        bg: 'rgb(var(--f-warning) / 0.14)',        barColor: 'rgb(var(--f-warning))' },
      overloaded: { label: 'Sobrecarregado',color: 'rgb(var(--f-danger))',         bg: 'rgb(var(--f-danger) / 0.12)',         barColor: 'rgb(var(--f-danger))' },
    };
    return map[s];
  }

  heatColor(count: number): string {
    // Escala índigo translúcida: compõe com qualquer fundo (dark/light).
    if (count === 0) return 'rgb(var(--c-100))';
    if (count === 1) return 'rgb(99 102 241 / 0.18)';
    if (count === 2) return 'rgb(99 102 241 / 0.45)';
    if (count <= 4)  return 'rgb(99 102 241 / 0.8)';
    return 'rgb(var(--f-danger))';
  }

  heatTitle(count: number, date: string): string {
    const d = new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
    return count === 0 ? `${d} — sem tarefas` : `${d} — ${count} tarefa(s) vencendo`;
  }

  formatMin(min: number): string {
    if (min === 0) return '—';
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? `${h}h${m > 0 ? ` ${m}min` : ''}` : `${m}min`;
  }

  readonly initials = initials;
}
