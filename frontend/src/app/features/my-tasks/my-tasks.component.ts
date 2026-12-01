import { Component, signal, inject, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DragDropModule, CdkDragDrop, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { TasksService } from '../../core/services/tasks.service';
import { ProjectsService } from '../../core/services/projects.service';
import { ToastService } from '../../core/services/toast.service';
import { ActiveCompanyService } from '../../core/services/active-company.service';
import { CompanyFilterComponent } from '../../shared/components/company-filter/company-filter.component';
import { KanbanCardComponent } from '../../shared/components/kanban-card/kanban-card.component';
import { Task, TaskStatus, Priority, Project, TASK_STATUS_CONFIG, PRIORITY_CONFIG } from '../../core/models';

interface Column {
  key: TaskStatus;
  label: string;
  tasks: Task[];
}

@Component({
  selector: 'ag-my-tasks',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DragDropModule, RouterLink, ReactiveFormsModule, CompanyFilterComponent, KanbanCardComponent],
  templateUrl: './my-tasks.component.html'
})
export class MyTasksComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly tasksService = inject(TasksService);
  private readonly projectsService = inject(ProjectsService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly activeCompany = inject(ActiveCompanyService);

  // ── State ──────────────────────────────────────────────────────────────────
  loading = signal(true);
  creating = signal(false);
  tasks = signal<Task[]>([]);
  projects = signal<Project[]>([]);
  showCreateModal = signal(false);
  companyFilter = signal<string | undefined>(undefined);

  // ── Kanban (Fase 8): as 5 colunas do fluxo (Fase 7) ────────────────────────
  readonly COLUMNS: TaskStatus[] = ['BACKLOG', 'IN_PROGRESS', 'TESTING', 'IN_REVIEW', 'DONE'];
  columns = signal<Column[]>([]);
  readonly connectedTo = this.COLUMNS.map((k) => `mt-${k}`);

  // ── Filters ────────────────────────────────────────────────────────────────
  taskSearch = signal('');
  selectedPriorities = signal<string[]>([]);
  selectedProject = signal<string | null>(null);
  openDropdown = signal<'priority' | 'project' | null>(null);
  openMenuId = signal<string | null>(null);

  priorityFilters = Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ key: k, label: v.label, color: v.color }));
  priorityOptions = Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ key: k, label: v.label }));

  private matchesFilters(task: Task): boolean {
    const q = this.taskSearch().toLowerCase().trim();
    if (q && !task.title.toLowerCase().includes(q)) return false;
    if (this.selectedPriorities().length > 0 && !this.selectedPriorities().includes(task.priority)) return false;
    if (this.selectedProject() && task.project?.name !== this.selectedProject()) return false;
    return true;
  }

  hasActiveFilters = computed(() =>
    this.taskSearch().trim().length > 0 ||
    this.selectedPriorities().length > 0 ||
    this.selectedProject() !== null,
  );

  createForm = this.fb.group({
    title:     ['', Validators.required],
    projectId: ['', Validators.required],
    priority:  ['MEDIUM'],
    dueDate:   [''],
  });

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  ngOnInit() {
    this.loadAll();
    document.addEventListener('click', this.closePopovers);
  }

  ngOnDestroy() { document.removeEventListener('click', this.closePopovers); }

  private closePopovers = () => {
    this.openDropdown.set(null);
    this.openMenuId.set(null);
  };

  /** Fase 6 (Geral): sem filtro a lista agrega as empresas do usuário; o filtro isola. */
  loadAll() {
    const companyId = this.companyFilter() ?? this.auth.currentCompanyId();
    this.tasksService.getMyTasks(companyId).subscribe({
      next: (data) => { this.tasks.set(data); this.loading.set(false); this.rebuildColumns(); },
      error: () => this.loading.set(false),
    });
    // Em Geral sem filtro, os projetos de todas as empresas alimentam filtro e criação
    // (o formulário de criação escolhe a empresa junto com o projeto — D4).
    this.projectsService.getAll(companyId).subscribe({ next: (data) => this.projects.set(data) });
  }

  onCompanyFilter(companyId?: string) {
    this.companyFilter.set(companyId);
    this.loadAll();
  }

  // ── Colunas ────────────────────────────────────────────────────────────────
  rebuildColumns() {
    const tasks = this.tasks().filter((t) => this.matchesFilters(t));
    this.columns.set(this.COLUMNS.map((key) => ({
      key,
      label: TASK_STATUS_CONFIG[key].label,
      tasks: tasks.filter((t) => t.status === key).sort((a, b) => a.position - b.position),
    })));
  }

  onDrop(event: CdkDragDrop<Task[]>, column: Column) {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(event.previousContainer.data, event.container.data, event.previousIndex, event.currentIndex);
    }
    this.cdr.markForCheck();

    const task = event.container.data[event.currentIndex];
    const prev = event.container.data[event.currentIndex - 1]?.position ?? 0;
    const next = event.container.data[event.currentIndex + 1]?.position;
    const position = next === undefined ? prev + 2 : Math.floor((prev + next) / 2) || prev + 1;

    this.tasksService.moveTask(task.id, column.key, position).subscribe({
      // Recibo: o nome da coluna vem da resposta do backend (status persistido).
      next: (updated) => {
        this.tasks.update((list) => list.map((t) => (t.id === task.id ? { ...t, ...updated } : t)));
        this.toast.success(`"${task.title}" está em ${TASK_STATUS_CONFIG[updated.status as TaskStatus]?.label ?? column.label}`);
      },
      error: () => {
        this.rebuildColumns();
        this.toast.error('Não foi possível mover — a lista foi recarregada, confira o estado da tarefa');
      },
    });
  }

  // ── CRUD ───────────────────────────────────────────────────────────────────
  createTask() {
    if (this.createForm.invalid) return;
    this.creating.set(true);
    const value = this.createForm.value;
    const userId = this.auth.user()?.id;
    this.tasksService.create({
      title: value.title!,
      projectId: value.projectId!,
      priority: value.priority as Priority,
      dueDate: value.dueDate || undefined,
      assigneeId: userId,
    }).subscribe({
      next: (task) => {
        this.tasks.update((list) => [task, ...list]);
        this.rebuildColumns();
        this.showCreateModal.set(false);
        this.createForm.reset({ priority: 'MEDIUM' });
        this.creating.set(false);
      },
      error: () => this.creating.set(false),
    });
  }

  moveTo(task: Task, status: TaskStatus) {
    this.tasksService.moveTask(task.id, status, task.position).subscribe({
      next: (updated) => {
        this.tasks.update((list) => list.map((t) => (t.id === task.id ? { ...t, status: updated.status } : t)));
        this.rebuildColumns();
        this.toast.success(`"${task.title}" está em ${TASK_STATUS_CONFIG[updated.status as TaskStatus]?.label ?? status}`);
      },
      error: () => this.toast.error('Não foi possível mover a tarefa'),
    });
  }

  deleteTask(task: Task) {
    this.tasksService.delete(task.id).subscribe({
      next: () => {
        this.tasks.update((list) => list.filter((t) => t.id !== task.id));
        this.rebuildColumns();
      },
    });
  }

  // ── Filters ────────────────────────────────────────────────────────────────
  togglePriority(value: string) {
    this.selectedPriorities.update((arr) =>
      arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value],
    );
    this.rebuildColumns();
  }

  pickProject(name: string | null) {
    this.selectedProject.set(name);
    this.openDropdown.set(null);
    this.rebuildColumns();
  }

  clearFilters() {
    this.taskSearch.set('');
    this.selectedPriorities.set([]);
    this.selectedProject.set(null);
    this.rebuildColumns();
  }

  onSearchChange(value: string) {
    this.taskSearch.set(value);
    this.rebuildColumns();
  }

  toggleDropdown(which: 'priority' | 'project') {
    this.openDropdown.set(this.openDropdown() === which ? null : which);
  }

  toggleMenu(id: string | null) {
    this.openMenuId.set(this.openMenuId() === id ? null : id);
  }

  priorityCfg(priority: string) {
    return PRIORITY_CONFIG[priority as Priority] ?? PRIORITY_CONFIG.MEDIUM;
  }
}
