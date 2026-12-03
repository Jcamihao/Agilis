import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../../environments/environment';

/** Resposta de POST /imports/tasks/preview (Fase 10 do plano). */
export interface ImportPreview {
  columns: string[];
  validRows: { line: number; title: string }[];
  rejected: { line: number; title: string; reason: string }[];
  totals: { rows: number; valid: number; rejected: number };
  companyId: string;
  projectName?: string;
}

/** Recibo de POST /imports/tasks/commit. */
export interface ImportReceipt {
  imported: number;
  rejected: number;
  ids: string[];
  idempotencyKey: string;
  duplicateOf?: string;
  rejectedRows: { line: number; reason: string }[];
}

@Injectable({ providedIn: 'root' })
export class ImportTasksService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly base = environment.apiUrl;

  /** O modelo é download autenticado (mesma técnica dos relatórios). */
  downloadTemplate(format: 'csv' | 'xlsx'): void {
    const a = document.createElement('a');
    this.http.get(`${this.base}/imports/tasks/template`, {
      params: new HttpParams().set('format', format),
      headers: { Authorization: `Bearer ${this.auth.token()}` },
      responseType: 'blob',
    }).subscribe((blob) => {
      a.href = URL.createObjectURL(blob);
      a.download = `modelo-importacao-tarefas.${format}`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  preview(file: File, companyId: string, projectId: string): Observable<ImportPreview> {
    return this.postForm<ImportPreview>('/imports/tasks/preview', file, companyId, projectId);
  }

  commit(file: File, companyId: string, projectId: string, idempotencyKey: string): Observable<ImportReceipt> {
    return this.postForm<ImportReceipt>('/imports/tasks/commit', file, companyId, projectId, idempotencyKey);
  }

  private postForm<T>(path: string, file: File, companyId: string, projectId: string, idempotencyKey?: string): Observable<T> {
    const form = new FormData();
    form.append('file', file, file.name);
    if (idempotencyKey) form.append('idempotencyKey', idempotencyKey);
    const params = new HttpParams().set('companyId', companyId).set('projectId', projectId);
    return this.http.post<{ data: T }>(`${this.base}${path}`, form, { params }).pipe(map((res) => res.data));
  }
}
