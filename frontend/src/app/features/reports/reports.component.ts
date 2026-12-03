import { Component, signal, inject, ChangeDetectionStrategy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder } from '@angular/forms';
import { AuthService } from '../../core/services/auth.service';
import { ReportsService } from '../../core/services/reports.service';
import { ActiveCompanyService } from '../../core/services/active-company.service';
import { CompanyFilterComponent } from '../../shared/components/company-filter/company-filter.component';
import { ToastService } from '../../core/services/toast.service';
import { MetricsApiService, CompanyMetrics } from '../../core/services/metrics-api.service';

interface ReportCard {
  key: string;
  title: string;
  description: string;
  icon: string;
  color: string;
}

@Component({
  selector: 'ag-reports',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, ReactiveFormsModule, CompanyFilterComponent],
  templateUrl: './reports.component.html',
  styleUrls: ['./reports.component.scss']
})
export class ReportsComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly reportsService = inject(ReportsService);
  readonly activeCompany = inject(ActiveCompanyService);
  private readonly toast = inject(ToastService);
  private readonly metricsApi = inject(MetricsApiService);
  companyFilter = signal<string | undefined>(undefined);
  private readonly fb = inject(FormBuilder);

  downloading = signal<string | null>(null);
  downloadSuccess = signal(false);

  filterForm = this.fb.group({
    from: [''], to: [''], status: [''], priority: [''],
  });

  reportCards: ReportCard[] = [
    {
      key: 'tasks',
      title: 'Relatório de Tarefas',
      description: 'Todas as tarefas com status, prioridade, responsável e datas. Filtros aplicáveis.',
      icon: 'task_alt',
      color: '#6366f1',
    },
    {
      key: 'productivity',
      title: 'Produtividade por Usuário',
      description: 'Taxa de conclusão, tarefas atrasadas e total por membro da equipe nos últimos 30 dias.',
      icon: 'insights',
      color: '#10b981',
    },
    {
      key: 'time-tracking',
      title: 'Time Tracking',
      description: 'Apontamentos de horas por tarefa e registros de ponto (entrada/saída) da equipe.',
      icon: 'schedule',
      color: '#06b6d4',
    },
  ];

  printPdf() {
    window.print();
  }

  onCompanyFilter(companyId?: string) {
    this.companyFilter.set(companyId);
    this.loadMetrics();
  }

  // ── Fluxo da empresa (Fase 14): números vindos do motor da Fase 12, origem sempre à mostra ──
  metrics = signal<CompanyMetrics | null>(null);
  metricsLoading = signal(false);

  loadMetrics(): void {
    this.metricsLoading.set(true);
    this.metricsApi.getCompany(this.companyFilter()).subscribe({
      next: (m) => { this.metrics.set(m); this.metricsLoading.set(false); },
      error: () => { this.metrics.set(null); this.metricsLoading.set(false); },
    });
  }

  ngOnInit(): void { this.loadMetrics(); }

  /** Altura da barra em % do maior valor (gráfico é CSS puro, sem lib nova). */
  barHeight(value: number, max: number): number {
    return max <= 0 ? 0 : Math.max(4, Math.round((value / max) * 100));
  }

  /** Maior p50/p85 do bloco de tempo em coluna (régua única das barras). */
  maxTime(m: CompanyMetrics): number {
    const vals = Object.values(m.timeInStatusH ?? {}).flatMap((b) => [b.p50 ?? 0, b.p85 ?? 0]);
    return Math.max(0, ...vals);
  }

  maxVazao(m: CompanyMetrics): number {
    return Math.max(1, ...(m.weeklyDone ?? [0]));
  }

  /** Vazão total das 8 semanas — zero significa "sem barras" (comparar via json|pipe é frágil com espaços). */
  vazaoTotal(m: CompanyMetrics): number {
    return (m.weeklyDone ?? []).reduce((s, v) => s + v, 0);
  }

  statusLabel(key: string): string {
    const labels: Record<string, string> = { BACKLOG: 'Backlog', IN_PROGRESS: 'Em dev', TESTING: 'Testes', IN_REVIEW: 'Validação', DONE: 'Finalizado' };
    return labels[key] ?? key;
  }

  formatHours(h: number | null | undefined): string {
    if (h == null) return '—';
    if (h < 1) return `${Math.round(h * 60)}min`;
    if (h < 48) return `${Math.round(h)}h`;
    return `${(h / 24).toFixed(1)}d`;
  }

  export(reportKey: string, format: 'csv' | 'excel') {
    // Fase 6 (Geral): o relatório de tarefas agrega todas as empresas (e ganha a
    // coluna Empresa); os outros são por empresa e pedem o filtro escolhido.
    const companyId = this.companyFilter() ?? this.auth.currentCompanyId();
    if (!companyId && reportKey !== 'tasks') {
      this.toast.info('Escolha uma empresa no filtro para este relatório');
      return;
    }

    const key = `${reportKey}_${format}`;
    this.downloading.set(key);

    const { from, to, status, priority } = this.filterForm.value;
    const filters: Record<string, string> = {};
    if (status)   filters['status']   = status;
    if (priority) filters['priority'] = priority;
    if (from)     filters['from']     = from;
    if (to)       filters['to']       = to;

    try {
      if (reportKey === 'tasks') {
        this.reportsService.downloadTasks(companyId, format, filters);
      } else if (reportKey === 'productivity' && companyId) {
        this.reportsService.downloadProductivity(companyId, format);
      } else if (reportKey === 'time-tracking' && companyId) {
        this.reportsService.downloadTimeTracking(companyId, format, from || undefined, to || undefined);
      }

      setTimeout(() => {
        this.downloading.set(null);
        this.downloadSuccess.set(true);
        setTimeout(() => this.downloadSuccess.set(false), 3000);
      }, 800);
    } catch {
      this.downloading.set(null);
    }
  }
}
