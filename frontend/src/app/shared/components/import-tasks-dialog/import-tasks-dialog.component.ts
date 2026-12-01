import { Component, EventEmitter, OnInit, Output, computed, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ImportTasksService, ImportPreview, ImportReceipt } from '../../../core/services/import-tasks.service';
import { ProjectsService } from '../../../core/services/projects.service';
import { ActiveCompanyService } from '../../../core/services/active-company.service';
import { Project } from '../../../core/models';

/**
 * Tela de importação de tarefas (Fase 11 do plano). Uma peça só, na ordem do fluxo:
 * destino (empresa só aparece no Modo Geral — D4) → arquivo/modelo → prévia com os
 * recusados por linha (D10) → confirmar → recibo. A chave de idempotência nasce com o
 * arquivo e sobrevive a tentativas: reconfirmar não duplica (o backend devolve o recibo).
 */
@Component({
  selector: 'app-import-tasks-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './import-tasks-dialog.component.html',
})
export class ImportTasksDialogComponent implements OnInit {
  readonly imports = inject(ImportTasksService);
  private readonly projectsService = inject(ProjectsService);
  readonly activeCompany = inject(ActiveCompanyService);

  /** Projeto pré-selecionado quando o botão veio de um projeto específico. */
  readonly presetProjectId = input<string | undefined>(undefined);
  @Output() readonly closed = new EventEmitter<void>();
  /** Emitido com o recibo para a tela chamadora recarregar a lista. */
  @Output() readonly imported = new EventEmitter<ImportReceipt>();

  companyId = signal<string | undefined>(undefined);
  projectId = signal<string | undefined>(undefined);
  projects = signal<Project[]>([]);

  file = signal<File | null>(null);
  idempotencyKey = signal<string>('');
  preview = signal<ImportPreview | null>(null);
  receipt = signal<ImportReceipt | null>(null);
  busy = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    // Fora do Geral o destino já está dado pela empresa ativa (Fase 5): carrega os
    // projetos dela e pré-seleciona o projeto de origem do botão, quando houver.
    const cid = this.activeCompany.id();
    if (!this.activeCompany.general() && cid) {
      this.projectsService.getAll(cid).subscribe({ next: (p) => this.projects.set(p) });
      const preset = this.presetProjectId();
      if (preset) this.projectId.set(preset);
    }
  }

  /** Empresa do destino: no Modo Geral o usuário escolhe; fora dele é a ativa. */
  readonly targetCompanyId = computed(() => this.companyId() ?? this.activeCompany.id());
  readonly needsCompanyChoice = computed(() => this.activeCompany.general());

  onCompanyChange(id: string | undefined): void {
    this.companyId.set(id);
    this.projectId.set(undefined);
    this.projects.set([]);
    this.resetAfterDestination();
    if (id) this.projectsService.getAll(id).subscribe({ next: (p) => this.projects.set(p) });
  }

  onProjectChange(id: string | undefined): void {
    this.projectId.set(id);
    this.resetAfterDestination();
  }

  private resetAfterDestination(): void {
    this.preview.set(null);
    this.error.set(null);
  }

  pickFile(file: File | null): void {
    if (file === this.file()) return; // "Voltar" com o mesmo arquivo mantém a chave
    this.file.set(file);
    this.preview.set(null);
    this.receipt.set(null);
    this.error.set(null);
    // Uma chave por arquivo escolhido: se a confirmação falhar e o usuário tentar de
    // novo com o mesmo arquivo, o backend responde "já processada" em vez de duplicar.
    this.idempotencyKey.set(file ? (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`) : '');
  }

  onFileInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.pickFile(input.files?.[0] ?? null);
  }

  canPreview = computed(() => !!this.file() && !!this.targetCompanyId() && !!this.projectId() && !this.busy());
  canCommit = computed(() => this.canPreview() && !!this.preview() && this.preview()!.totals.valid > 0);

  runPreview(): void {
    const file = this.file(), companyId = this.targetCompanyId(), projectId = this.projectId();
    if (!file || !companyId || !projectId) return;
    this.busy.set(true);
    this.error.set(null);
    this.imports.preview(file, companyId, projectId).subscribe({
      next: (p) => { this.preview.set(p); this.busy.set(false); },
      error: (err) => { this.error.set(this.reason(err)); this.preview.set(null); this.busy.set(false); },
    });
  }

  confirm(): void {
    const file = this.file(), companyId = this.targetCompanyId(), projectId = this.projectId(), key = this.idempotencyKey();
    if (!file || !companyId || !projectId || !key) return;
    this.busy.set(true);
    this.error.set(null);
    this.imports.commit(file, companyId, projectId, key).subscribe({
      next: (r) => {
        this.receipt.set(r);
        this.busy.set(false);
        this.imported.emit(r);
      },
      error: (err) => {
        // Não dizemos "tente de novo" às cegas: com a mesma chave o backend ou repete
        // o recibo (não duplicou) ou orienta conferir — repassar o erro cru bastaria
        // para o usuário criar tarefas duplas por conta própria.
        this.error.set(`${this.reason(err)} — confira a lista antes de repetir.`);
        this.busy.set(false);
      },
    });
  }

  close(): void { this.closed.emit(); }

  private reason(err: any): string {
    const m = err?.error?.message ?? err?.message;
    return typeof m === 'string' ? m : 'Falha inesperada no envio';
  }
}
