import { Component, signal, inject, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DragDropModule, CdkDragDrop, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { AuthService } from '../../core/services/auth.service';
import { TasksService } from '../../core/services/tasks.service';
import { ProjectsService } from '../../core/services/projects.service';
import { TeamsService } from '../../core/services/teams.service';
import { UsersService, CompanyMember } from '../../core/services/users.service';
import { ToastService } from '../../core/services/toast.service';
import { ActiveCompanyService } from '../../core/services/active-company.service';
import { CompanyFilterComponent } from '../../shared/components/company-filter/company-filter.component';
import { KanbanCardComponent } from '../../shared/components/kanban-card/kanban-card.component';
import { Task, TaskStatus, Project, Team, TASK_STATUS_CONFIG, PRIORITY_CONFIG } from '../../core/models';

interface BoardColumn {
  key: TaskStatus;
  label: string;
  items: Task[];
  total: number;
  page: number;
  loading: boolean;
}

@Component({
  selector: 'ag-team-kanban',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, DragDropModule, CompanyFilterComponent, KanbanCardComponent],
  templateUrl: './team-kanban.component.html',
})
export class TeamKanbanComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly tasksService = inject(TasksService);
  private readonly projectsService = inject(ProjectsService);
  private readonly teamsService = inject(TeamsService);
  private readonly usersService = inject(UsersService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  readonly activeCompany = inject(ActiveCompanyService);

  readonly COLUMNS: TaskStatus[] = ['BACKLOG', 'IN_PROGRESS', 'TESTING', 'IN_REVIEW', 'DONE'];
  readonly connectedTo = this.COLUMNS.map((k) => `team-${k}`);
  private readonly PAGE_SIZE = 50;

  columns = signal<BoardColumn[]>(this.COLUMNS.map((key) => ({
    key, label: TASK_STATUS_CONFIG[key].label, items: [], total: 0, page: 0, loading: false,
  })));

  companyFilter = signal<string | undefined>(undefined);
  projects = signal<Project[]>([]);
  teams = signal<Team[]>([]);
  members = signal<CompanyMember[]>([]);

  filterProject = signal<string | undefined>(undefined);
  filterTeam = signal<string | undefined>(undefined);
  filterAssignee = signal<string | undefined>(undefined);
  filterPriority = signal<string | undefined>(undefined);
  loadingOptions = signal(false);

  priorityOptions = Object.entries(PRIORITY_CONFIG).map(([k, v]) => ({ key: k, label: v.label }));

  /** Empresa do board: filtro do Geral > empresa ativa > nada (sem empresa = vazio). */
  private companyId(): string | undefined {
    return this.companyFilter() ?? this.auth.currentCompanyId();
  }

  /** D17 (como recomendado): o board é da empresa — em Geral, todas as empresas do usuário. */
  readonly hasCompanyContext = computed(() => this.activeCompany.general() || !!this.companyId());

  ngOnInit() {
    this.reloadAll();
    document.addEventListener('click', this.closeAll);
  }

  ngOnDestroy() { document.removeEventListener('click', this.closeAll); }

  openMenuId = signal<string | null>(null);
  private closeAll = () => this.openMenuId.set(null);

  reloadAll() {
    this.loadOptions();
    this.columns.update((cols) => cols.map((c) => ({ ...c, items: [], total: 0, page: 0 })));
    this.COLUMNS.forEach((key) => this.loadColumn(key));
  }

  /** Em Geral o board soma as empresas (sem companyId); com filtro, é uma só (Fase 6). */
  private loadOptions() {
    const cid = this.companyId();
    // D17: em Geral o board soma todas as empresas — os projetos alimentam o filtro.
    const scope = cid ?? 'ALL';
    if (scope === 'ALL') {
      this.projectsService.getAll(undefined).subscribe({ next: (p) => this.projects.set(p) });
      this.teams.set([]);
      this.members.set([]);
      return;
    }
    this.loadCompanyOptions(cid!);
  }

  /** Em Geral com filtro de empresa, opções específicas daquela empresa. */
  onScopedCompanyChange(companyId: string | undefined) {
    this.filterProject.set(undefined);
    this.filterTeam.set(undefined);
    this.filterAssignee.set(undefined);
    if (companyId) this.loadCompanyOptions(companyId);
    else this.loadOptions();
    this.reloadBoard();
  }

  private loadCompanyOptions(companyId: string) {
    this.loadingOptions.set(true);
    this.projectsService.getAll(companyId).subscribe({ next: (p) => this.projects.set(p) });
    this.teamsService.getAll(companyId).subscribe({
      next: (t) => { this.teams.set(t); this.loadingOptions.set(false); },
      error: () => this.loadingOptions.set(false),
    });
    this.usersService.getCompanyMembers(companyId).subscribe({ next: (m) => this.members.set(m) });
  }

  private filterParams(): Record<string, string> {
    const p: Record<string, string> = {};
    const cid = this.companyId();
    if (cid) p['companyId'] = cid;
    if (this.filterProject())  p['projectId']  = this.filterProject()!;
    if (this.filterTeam())     p['teamId']     = this.filterTeam()!;
    if (this.filterAssignee()) p['assigneeId'] = this.filterAssignee()!;
    if (this.filterPriority()) p['priority']   = this.filterPriority()!;
    return p;
  }

  loadColumn(status: TaskStatus, page = 0) {
    this.columns.update((cols) => cols.map((c) => (c.key === status ? { ...c, loading: true } : c)));
    this.tasksService.getCompanyColumn(status, { ...this.filterParams(), page, size: this.PAGE_SIZE }).subscribe({
      next: (res) => {
        this.columns.update((cols) => cols.map((c) => (c.key === status ? {
          ...c,
          items: page === 0 ? res.items : [...c.items, ...res.items],
          total: res.total,
          page,
          loading: false,
        } : c)));
        this.cdr.markForCheck();
      },
      error: () => this.columns.update((cols) => cols.map((c) => (c.key === status ? { ...c, loading: false } : c))),
    });
  }

  loadMore(column: BoardColumn) { this.loadColumn(column.key, column.page + 1); }

  onCompanyScoped(companyId?: string) {
    this.companyFilter.set(companyId);
    this.onScopedCompanyChange(companyId);
  }

  reloadBoard() {
    this.columns.update((cols) => cols.map((c) => ({ ...c, items: [], total: 0, page: 0 })));
    this.COLUMNS.forEach((key) => this.loadColumn(key));
  }

  // ── D18: OWNER/ADMIN movem tudo; MEMBER só as suas (responsável ou criador) ──
  canDrag(task: Task): boolean {
    const userId = this.auth.user()?.id;
    if (task.assigneeId === userId || task.creatorId === userId) return true;
    const companyId = task.project?.companyId ?? this.companyId();
    const membership = this.auth.user()?.companies?.find((c) => c.companyId === companyId);
    return membership?.role === 'OWNER' || membership?.role === 'ADMIN';
  }

  onDrop(event: CdkDragDrop<Task[]>, column: BoardColumn) {
    const task = event.previousContainer.data[event.previousIndex];
    if (!this.canDrag(task)) {
      this.reloadBoard();
      this.toast.info('Você só move tarefas em que é responsável ou criou');
      return;
    }
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
    } else {
      transferArrayItem(event.previousContainer.data, event.container.data, event.previousIndex, event.currentIndex);
    }
    this.cdr.markForCheck();

    const moved = event.container.data[event.currentIndex];
    const prev = event.container.data[event.currentIndex - 1]?.position ?? 0;
    const next = event.container.data[event.currentIndex + 1]?.position;
    const position = next === undefined ? prev + 2 : Math.floor((prev + next) / 2) || prev + 1;

    this.tasksService.moveTask(moved.id, column.key, position).subscribe({
      next: (updated) => this.toast.success(`"${moved.title}" está em ${column.label}`),
      error: () => {
        this.reloadBoard();
        this.toast.error('Não foi possível mover — o quadro recarregou, confira o estado da tarefa');
      },
    });
  }

  onFilterChange(which: 'project' | 'team' | 'assignee' | 'priority', value: string | undefined) {
    if (which === 'project')   this.filterProject.set(value || undefined);
    if (which === 'team')      this.filterTeam.set(value || undefined);
    if (which === 'assignee')  this.filterAssignee.set(value || undefined);
    if (which === 'priority')  this.filterPriority.set(value || undefined);
    this.reloadBoard();
  }

  clearFilters() {
    this.filterProject.set(undefined);
    this.filterTeam.set(undefined);
    this.filterAssignee.set(undefined);
    this.filterPriority.set(undefined);
    this.reloadBoard();
  }

  readonly hasFilters = computed(() =>
    !!this.filterProject() || !!this.filterTeam() || !!this.filterAssignee() || !!this.filterPriority());
}
