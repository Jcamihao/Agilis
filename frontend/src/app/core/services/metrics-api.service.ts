import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';

export interface MetricBlock {
  samples: number;
  p50: number | null;
  p85: number | null;
  mean?: number | null;
  max?: number | null;
}

export interface CompanyMetrics {
  companyId: string | null;
  companies: number;
  evaluatedAt: string;
  totals: { tasks: number; wip: number; done: number; projects: number; byColumn: Record<string, number> };
  wipByAssignee: { name: string; count: number }[];
  cycleTimeH: MetricBlock;
  timeInStatusH: Record<string, MetricBlock>;
  weeklyDone: number[];
  trendSlope: number | null;
  overdue: { withDue: number; late: number; rate: number | null };
  reworkTasks: number;
  stalled: number;
  anomalies: { taskId: string; title: string; status: string; hoursInStatus: number; threshold: number }[];
}

@Injectable({ providedIn: 'root' })
export class MetricsApiService {
  private readonly api = inject(ApiService);

  /** Sem companyId = Modo Geral somando as empresas do usuário (Fase 6). */
  getCompany(companyId?: string) {
    return this.api.get<CompanyMetrics>('/metrics/company', companyId ? { companyId } : {});
  }
}
