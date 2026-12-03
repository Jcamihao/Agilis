import { Component, Input, Output, EventEmitter, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ThemeService } from '../../core/services/theme.service';
import { ActiveCompanyService } from '../../core/services/active-company.service';

interface NavItem {
  label: string;
  icon: string;
  route: string;
  badge?: number;
  adminOnly?: boolean;
}

interface NavSection {
  key: string;
  label: string;
  items: NavItem[];
}

@Component({
  selector: 'ag-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrls: ['./sidebar.component.scss']
})
export class SidebarComponent {
  @Input() collapsed = false;
  @Input() mobile = false;
  @Output() toggleCollapse = new EventEmitter<void>();
  @Output() navigate = new EventEmitter<void>();

  private readonly auth = inject(AuthService);
  readonly themeSvc = inject(ThemeService);
  readonly user = this.auth.user;
  // Empresa ativa da sessão (Fase 5): não é mais companies[0] fixo.
  private readonly activeCompany = inject(ActiveCompanyService);
  readonly companyName = this.activeCompany.name;
  readonly isAdmin = () => {
    const role = this.user()?.companies?.[0]?.role;
    return role === 'OWNER' || role === 'ADMIN';
  };

  // Seções sempre visíveis (sem colapso)
  mainNav: NavItem[] = [
    { label: 'Dashboard',      icon: 'space_dashboard', route: '/dashboard' },
    { label: 'Minhas Tarefas', icon: 'check_circle',    route: '/my-tasks' },
    { label: 'Aprovações',     icon: 'approval',        route: '/approvals' },
    { label: 'Calendário',     icon: 'calendar_month',  route: '/calendar' },
    { label: 'Kanban',         icon: 'view_kanban',     route: '/kanban' },
  ];


  // Seções colapsáveis
  sections: NavSection[] = [
    {
      key: 'org',
      label: 'Organização',
      items: [
        { label: 'Projetos', icon: 'folder_open',    route: '/projects' },
        { label: 'Equipes',  icon: 'groups',          route: '/teams' },
        { label: 'Membros',  icon: 'manage_accounts', route: '/members' },
        { label: 'Empresas', icon: 'corporate_fare',  route: '/companies' },
      ],
    },
    {
      key: 'intel',
      label: 'Inteligência',
      items: [
        { label: 'Insights',          icon: 'tips_and_updates', route: '/insights' },
        { label: 'Carga de Trabalho', icon: 'heatmap',          route: '/workload' },
      ],
    },
    {
      key: 'adm',
      label: 'Administração',
      items: [
        { label: 'Relatórios',          icon: 'summarize',     route: '/reports' },
        { label: 'Diagnóstico',         icon: 'monitoring',    route: '/diagnostico', adminOnly: true },
      ],
    },
  ];

  // Expanded state: org aberta por padrão, resto fechado
  private expanded = signal<Record<string, boolean>>({ org: true });

  isExpanded(key: string): boolean {
    return this.expanded()[key] ?? false;
  }

  toggleSection(key: string) {
    this.expanded.update(m => ({ ...m, [key]: !m[key] }));
  }
}
