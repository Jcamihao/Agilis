import { Component, signal, inject, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormControl, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CompaniesService } from '../../core/services/companies.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { ActiveCompanyService } from '../../core/services/active-company.service';
import { Company } from '../../core/models';

@Component({
  selector: 'ag-companies',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  templateUrl: './companies.component.html',
  styleUrls: ['./companies.component.scss']
})
export class CompaniesComponent implements OnInit, OnDestroy {
  private readonly service = inject(CompaniesService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  readonly active = inject(ActiveCompanyService);

  loading = signal(true);
  saving = signal(false);
  updating = signal(false);
  companies = signal<Company[]>([]);
  showModal = signal(false);
  showEditModal = signal(false);
  showManageModal = signal(false);
  editingCompany = signal<Company | null>(null);
  managingCompany = signal<Company | null>(null);

  menuFor = signal<string | null>(null);
  showDeleteModal = signal(false);
  deletingCompany = signal<Company | null>(null);
  deleting = signal(false);
  deleteConfirm = new FormControl('', [Validators.required]);

  form = this.fb.group({ name: ['', Validators.required] });
  editForm = this.fb.group({ name: ['', Validators.required] });

  private closeMenus = () => this.menuFor.set(null);

  ngOnInit() {
    document.addEventListener('click', this.closeMenus);
    this.service.getAll().subscribe({
      next: (data) => { this.companies.set(data); this.loading.set(false); },
      error: () => this.loading.set(false),
    });
  }

  ngOnDestroy() { document.removeEventListener('click', this.closeMenus); }

  toggleMenu(id: string, ev: MouseEvent) {
    ev.stopPropagation();
    this.menuFor.set(this.menuFor() === id ? null : id);
  }

  createCompany() {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.service.create({ name: this.form.value.name! }).subscribe({
      next: (c) => {
        this.companies.update((list) => [c, ...list]);
        this.showModal.set(false);
        this.form.reset();
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }

  openEdit(company: Company) {
    this.editingCompany.set(company);
    this.editForm.reset({ name: company.name });
    this.showEditModal.set(true);
  }

  saveEdit() {
    const company = this.editingCompany();
    if (!company || this.editForm.invalid) return;
    this.updating.set(true);
    this.service.update(company.id, { name: this.editForm.value.name! }).subscribe({
      next: (updated) => {
        this.companies.update((list) => list.map((c) => c.id === updated.id ? { ...c, ...updated } : c));
        this.showEditModal.set(false);
        this.updating.set(false);
      },
      error: () => this.updating.set(false),
    });
  }

  useAsActive(company: Company) {
    this.menuFor.set(null);
    this.active.set(company.id, { reload: true });
  }

  openManage(company: Company) {
    this.managingCompany.set(company);
    this.showManageModal.set(true);
  }

  // ── Exclusão (v3.16.2) — só o OWNER da empresa; ADMIN não vê nem dispara ──

  isOwner(companyId: string) {
    return this.auth.user()?.companies?.find((uc) => uc.companyId === companyId)?.role === 'OWNER';
  }

  openDelete(company: Company) {
    this.deletingCompany.set(company);
    this.deleteConfirm.reset('');
    this.showManageModal.set(false);
    this.showDeleteModal.set(true);
  }

  get deleteNameMatches() {
    const company = this.deletingCompany();
    return !!company && this.deleteConfirm.value?.trim() === company.name;
  }

  confirmDelete() {
    const company = this.deletingCompany();
    if (!company || !this.deleteNameMatches || this.deleting()) return;
    this.deleting.set(true);
    this.service.remove(company.id).subscribe({
      next: (res) => {
        this.companies.update((list) => list.filter((c) => c.id !== company.id));
        this.showDeleteModal.set(false);
        this.deleting.set(false);

        // D5: excluir a empresa ativa troca para a próxima automaticamente. O perfil
        // perde a empresa; a chave de empresa ativa é limpa — currentCompanyId, sem
        // valor salvo válido, cai na primeira restante.
        this.active.forget(company.id);
        const list = this.auth.user()?.companies ?? [];
        this.auth.updateUser({ companies: list.filter((uc) => uc.companyId !== company.id) });
        this.toast.success(`"${res.name}" excluída — ${res.projects} projetos, ${res.tasks} tarefas, ${res.members} membros removidos`);
      },
      error: (err) => {
        this.deleting.set(false);
        this.toast.error(err?.error?.message ?? 'Não foi possível excluir a empresa');
      },
    });
  }

  navigateTo(route: string) {
    this.showManageModal.set(false);
    this.router.navigate([`/${route}`]);
  }

  getStats(company: Company) {
    return [
      { value: company._count?.teams ?? 0, label: 'Equipes' },
      { value: company._count?.projects ?? 0, label: 'Projetos' },
      { value: company._count?.users ?? 0, label: 'Membros' },
    ];
  }
}
