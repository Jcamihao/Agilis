import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Task, TaskStatus, Priority, TASK_STATUS_CONFIG, PRIORITY_CONFIG } from '../../../core/models';
import { formatDate } from '../../../core/utils/format';

/**
 * Cartão de tarefa para Kanban (Fase 8 — Minhas Tarefas; a equipe usa o mesmo na Fase 9).
 * Presentacional: o drag (CDK) e as ações pertencem à tela; aqui só a leitura do card.
 * O Kanban do projeto manteve o cartão próprio dele (checkbox de massa, sprint, bloqueio —
 * nada disso existe nas outras telas); extrair aquilo é refatoração fora do escopo.
 */
@Component({
  selector: 'app-kanban-card',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-1.5 mb-2 flex-wrap">
      <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider"
            [style.background]="priority().color + '1a'"
            [style.color]="priority().color">
        <span class="material-symbols-rounded text-[11px]">{{ priority().icon }}</span>
        {{ priority().label }}
      </span>
      @if (showStatus()) {
        <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold"
              [style.background]="status().color + '1a'"
              [style.color]="status().color">
          {{ status().label }}
        </span>
      }
    </div>

    <p class="text-sm font-semibold leading-snug mb-2.5" style="color: rgb(var(--c-text-100, var(--c-text)));">{{ task().title }}</p>

    <div class="flex items-center gap-1.5 flex-wrap">
      @if (showProject() && task().project) {
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium truncate max-w-[140px]"
              style="background: rgb(var(--c-border) / 0.06); color: rgb(var(--c-500));">
          <span class="w-1.5 h-1.5 rounded-full flex-shrink-0" [style.background]="task().project!.color"></span>
          {{ task().project!.name }}
        </span>
      }
      @if (showCompany() && company(); as company) {
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider truncate max-w-[120px]"
              style="background: rgb(var(--c-border) / 0.08); color: rgb(var(--c-500));"
              [title]="'Empresa: ' + company">
          <span class="material-symbols-rounded text-[11px]">corporate_fare</span>{{ company }}
        </span>
      }
      @if (showAssignee() && task().assignee; as who) {
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium truncate max-w-[120px]"
              style="background: rgb(var(--c-border) / 0.06); color: rgb(var(--c-500));"
              [title]="'Responsável: ' + who.name">
          <span class="inline-flex w-4 h-4 rounded-full items-center justify-center text-[8px] font-bold text-white flex-shrink-0"
                style="background: rgb(var(--p-600, 99 102 241));">{{ who.name.slice(0, 1).toUpperCase() }}</span>
          {{ who.name }}
        </span>
      }
      @if (dueText(); as due) {
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold"
              [class.ml-auto]="!showAssignee()"
              [style.color]="dueOverdue() ? 'rgb(220 38 38)' : 'rgb(var(--c-500))'"
              [style.background]="dueOverdue() ? 'rgba(220,38,38,0.08)' : 'rgb(var(--c-border) / 0.05)'">
          <span class="material-symbols-rounded text-[11px]">event</span>{{ due }}
        </span>
      }
    </div>
  `,
})
export class KanbanCardComponent {
  readonly task = input.required<Task>();
  readonly showProject = input(false);
  /** Etiqueta da empresa (Modo Geral, Fase 6/8): o chamador liga quando está em Geral. */
  readonly showCompany = input(false);
  /** Status no card — útil quando a tela não é coluna-por-status. */
  readonly showStatus = input(false);
  /** Responsável no card (Kanban da equipe, Fase 9). */
  readonly showAssignee = input(false);

  readonly company = computed(() => this.task().project?.company?.name ?? '');

  readonly dueText = computed(() => {
    const due = this.task().dueDate;
    if (!due) return '';
    if (this.isDueToday(due)) return 'Hoje';
    return formatDate(due);
  });
  readonly dueOverdue = computed(() => {
    const due = this.task().dueDate;
    return !!due && new Date(due) < new Date() && this.task().status !== 'DONE';
  });

  priority() { return PRIORITY_CONFIG[this.task().priority as Priority] ?? PRIORITY_CONFIG.MEDIUM; }
  status()   { return TASK_STATUS_CONFIG[this.task().status as TaskStatus] ?? TASK_STATUS_CONFIG.BACKLOG; }

  private isDueToday(date: string): boolean {
    const d = new Date(date), now = new Date();
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  }
}
