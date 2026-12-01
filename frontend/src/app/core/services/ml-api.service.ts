import { Injectable, inject } from '@angular/core';
import { ApiService } from './api.service';

export interface TaskRisk {
  taskId: string;
  title: string;
  probability: number;
  factors: { name: string; direction: 'aumenta' | 'diminui' }[];
}

export interface MlForecast {
  mode: 'selah' | 'model' | 'baseline';
  evaluatedAt: string;
  companies: number;
  sampleSize: number;
  reason?: string;
  detail?: string;
  bottleneck: { kind: string; name: string; open: number; evidence: string; probableCause: string } | null;
  loadForecast14d: { name: string; open: number; projectedDone14: number; expectedOpenIn14: number; overloaded: boolean }[];
  anomalies: { taskId: string; title: string; status: string; hoursInStatus: number; threshold: number }[];
  evaluation?: { testSize: number; modelBrier: number; baselineBrier: number; modelAccuracy: number; baselineAccuracy: number; beatsBaseline: boolean; trainRate: number };
  baseline?: { overdueRate: number | null; risks?: TaskRisk[] };
  risks?: TaskRisk[];
}

@Injectable({ providedIn: 'root' })
export class MlApiService {
  private readonly api = inject(ApiService);

  getForecast(companyId?: string) {
    return this.api.get<MlForecast>('/ml/forecast', companyId ? { companyId } : {});
  }
}
