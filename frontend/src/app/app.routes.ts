import { Routes } from '@angular/router';
import { authGuard, publicGuard } from './core/guards/auth.guard';
import { companyRequiredGuard } from './core/company-required.guard';

export const routes: Routes = [
  {
    // Public marketing page — matches only the bare root URL, so it never
    // shadows '/dashboard', '/projects', etc. below. Not guarded: it's meant
    // to be seen by logged-out visitors before they hit /auth/login.
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./features/landing/landing.component').then((m) => m.LandingComponent),
    title: 'Agilis — Gestão Operacional para Equipes',
  },
  {
    path: 'auth',
    canActivate: [publicGuard],
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },
  {
    // Convite por link: pública (quem não tem conta também abre). Fora de authGuard e publicGuard.
    path: 'convite/:token',
    loadComponent: () => import('./features/invite-accept/invite-accept.component').then((m) => m.InviteAcceptComponent),
    title: 'Convite — Agilis',
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/main-layout/main-layout.component').then((m) => m.MainLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
        title: 'Dashboard — Agilis',
      },
      {
        path: 'companies',
        loadComponent: () => import('./features/companies/companies.component').then((m) => m.CompaniesComponent),
        title: 'Empresas — Agilis',
      },
      {
        path: 'teams',
        canActivate: [companyRequiredGuard],
        loadComponent: () => import('./features/teams/teams.component').then((m) => m.TeamsComponent),
        title: 'Equipes — Agilis',
      },
      {
        path: 'members',
        canActivate: [companyRequiredGuard],
        loadComponent: () => import('./features/members/members.component').then((m) => m.MembersComponent),
        title: 'Membros — Agilis',
      },
      {
        path: 'projects',
        loadComponent: () => import('./features/projects/projects.component').then((m) => m.ProjectsComponent),
        title: 'Projetos — Agilis',
      },
      {
        path: 'projects/:id/kanban',
        loadComponent: () => import('./features/kanban/kanban.component').then((m) => m.KanbanComponent),
        title: 'Kanban — Agilis',
      },
      {
        path: 'projects/:id/list',
        loadComponent: () => import('./features/list-view/list-view.component').then((m) => m.ListViewComponent),
        title: 'Lista — Agilis',
      },
      {
        path: 'projects/:id/time-report',
        loadComponent: () => import('./features/time-report/time-report.component').then((m) => m.TimeReportComponent),
        title: 'Tempo — Agilis',
      },
      {
        path: 'approvals',
        canActivate: [companyRequiredGuard],
        loadComponent: () => import('./features/approvals/approvals.component').then((m) => m.ApprovalsComponent),
        title: 'Aprovações — Agilis',
      },
      {
        path: 'projects/:id/settings',
        loadComponent: () => import('./features/project-settings/project-settings.component').then((m) => m.ProjectSettingsComponent),
        title: 'Configurações do Projeto — Agilis',
      },
      {
        path: 'kanban',
        loadComponent: () => import('./features/team-kanban/team-kanban.component').then((m) => m.TeamKanbanComponent),
        title: 'Kanban da Equipe — Agilis',
      },
      {
        path: 'my-tasks',
        loadComponent: () => import('./features/my-tasks/my-tasks.component').then((m) => m.MyTasksComponent),
        title: 'Minhas Tarefas — Agilis',
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/profile/profile.component').then((m) => m.ProfileComponent),
        title: 'Perfil — Agilis',
      },
      {
        path: 'calendar',
        loadComponent: () => import('./features/calendar/calendar.component').then((m) => m.CalendarComponent),
        title: 'Calendário — Agilis',
      },
      {
        path: 'notifications',
        loadComponent: () => import('./features/notifications/notifications.component').then((m) => m.NotificationsComponent),
        title: 'Notificações — Agilis',
      },
      {
        path: 'workload',
        canActivate: [companyRequiredGuard],
        loadComponent: () => import('./features/workload/workload.component').then((m) => m.WorkloadComponent),
        title: 'Carga de Trabalho — Agilis',
      },
      {
        path: 'diagnostico',
        loadComponent: () => import('./features/diagnostico/diagnostico.component').then((m) => m.DiagnosticoComponent),
        title: 'Diagnóstico — Agilis',
      },
      {
        path: 'insights',
        canActivate: [companyRequiredGuard],
        loadComponent: () => import('./features/insights-page/insights-page.component').then((m) => m.InsightsPageComponent),
        title: 'Insights — Agilis',
      },
      {
        path: 'reports',
        loadComponent: () => import('./features/reports/reports.component').then((m) => m.ReportsComponent),
        title: 'Relatórios — Agilis',
      },
      {
        path: 'projects/:id/sprint-planning',
        loadComponent: () => import('./features/sprint-planning/sprint-planning.component').then((m) => m.SprintPlanningComponent),
        title: 'Sprint Planning — Agilis',
      },
    ],
  },
  { path: '**', redirectTo: '/dashboard' },
];
