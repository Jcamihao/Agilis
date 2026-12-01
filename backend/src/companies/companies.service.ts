import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { memberCompanyIds } from '../common/company-scope';
import { CreateCompanyDto } from './dto/create-company.dto';

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string) {
    return this.prisma.company.findMany({
      where: { users: { some: { userId } } },
      include: {
        _count: { select: { teams: true, projects: true, users: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, userId: string) {
    const company = await this.prisma.company.findFirst({
      where: { id, users: { some: { userId } } },
      include: {
        teams: { include: { _count: { select: { members: true } } } },
        projects: { include: { _count: { select: { tasks: true } } } },
        users: { include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } } },
        _count: { select: { teams: true, projects: true, users: true } },
      },
    });

    if (!company) throw new NotFoundException('Empresa não encontrada');
    return company;
  }

  async create(dto: CreateCompanyDto, userId: string) {
    const slug = dto.slug || dto.name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');

    return this.prisma.company.create({
      data: {
        name: dto.name,
        slug: `${slug}-${Date.now().toString(36)}`,
        logoUrl: dto.logoUrl,
        users: { create: { userId, role: 'OWNER' } },
      },
    });
  }

  async update(id: string, dto: Partial<CreateCompanyDto>, userId: string) {
    await this.checkOwnership(id, userId);
    return this.prisma.company.update({ where: { id }, data: dto });
  }

  /**
   * Exclusão de empresa com todos os dados (v3.16.2). Só o OWNER da empresa —
   * ADMIN renomeia, mas apagar a conta inteira não se delega.
   *
   * Delete explícito folha→raiz numa transação (decisão do plano, não reliance
   * em cascade): funciona com ou sem `onDelete: Cascade` no banco e cobre as
   * tabelas SEM FK para company — Notification e Activity — que sobreviveriam
   * ao cascade apontando para tarefas que não existem mais.
   *
   * Deliberadamente NÃO apagados: AiUsageLog, ProductEvent e ErrorLog. São
   * instrumento do fundador (sem FK, nunca aparecem no app) — histórico de
   * custo e de uso sobrevive à empresa, como um extrato sobrevive ao cliente.
   * Arquivos de attachment: só a linha some; o byte em uploads/ fica órfão
   * (mesmo comportamento da exclusão de tarefa hoje — registrado no HANDOFF).
   */
  async remove(id: string, userId: string) {
    const membership = await this.prisma.userCompany.findFirst({
      where: { companyId: id, userId, role: 'OWNER' },
    });
    if (!membership) throw new ForbiddenException('Só o dono da empresa pode excluí-la');

    const company = await this.prisma.company.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!company) throw new NotFoundException('Empresa não encontrada');

    // D1: bloquear a última empresa do usuário — sem isso, o dono se auto-expulsa
    // do Agilis (a sessão não tem empresa nenhuma). Interpretação registrada:
    // "última empresa do usuário" = a empresa que QUEM PEDE tem; a empresa pode
    // ter outros membros e continuar sendo a última do dono que exclui.
    const companiesOfRequester = await this.prisma.userCompany.count({ where: { userId } });
    if (companiesOfRequester <= 1) {
      throw new BadRequestException('Você não pode excluir sua última empresa. Crie ou entre em outra antes.');
    }

    const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
    const [projects, teams, conversations, insights] = await Promise.all([
      this.prisma.project.findMany({ where: { companyId: id }, select: { id: true } }),
      this.prisma.team.findMany({ where: { companyId: id }, select: { id: true } }),
      this.prisma.aiConversation.findMany({ where: { companyId: id }, select: { id: true } }),
      this.prisma.insight.findMany({ where: { companyId: id }, select: { id: true } }),
    ]);
    const projectIds = ids(projects);
    const teamIds = ids(teams);
    const conversationIds = ids(conversations);
    const insightIds = ids(insights);

    const tasks = await this.prisma.task.findMany({ where: { projectId: { in: projectIds } }, select: { id: true } });
    const taskIds = ids(tasks);
    const comments = await this.prisma.comment.findMany({ where: { taskId: { in: taskIds } }, select: { id: true } });
    const commentIds = ids(comments);
    const memberCount = await this.prisma.userCompany.count({ where: { companyId: id } });

    await this.prisma.$transaction(
      async (tx) => {
        // 1. Folhas de task (ordem importa só para leitura humana; o delete é atômico)
        await tx.mention.deleteMany({ where: { commentId: { in: commentIds } } });
        await tx.comment.deleteMany({ where: { taskId: { in: taskIds } } });
        await tx.attachment.deleteMany({ where: { taskId: { in: taskIds } } });
        await tx.timeEntry.deleteMany({ where: { taskId: { in: taskIds } } });
        await tx.taskParticipant.deleteMany({ where: { taskId: { in: taskIds } } });
        await tx.customFieldValue.deleteMany({ where: { taskId: { in: taskIds } } });
        await tx.taskApproval.deleteMany({ where: { taskId: { in: taskIds } } });

        // 2. Sem FK para company: só somem se apagados aqui. Notificações de
        //    qualquer pessoa que apontem para item desta empresa (uuid não colide
        //    entre tabelas, então match por entityId basta); atividades da empresa.
        await tx.notification.deleteMany({
          where: { entityId: { in: [...taskIds, ...projectIds, ...commentIds, ...insightIds] } },
        });
        await tx.activity.deleteMany({
          where: { OR: [{ taskId: { in: taskIds } }, { entityId: { in: [...projectIds, ...taskIds] } }] },
        });

        // 3. Task e o que pendura direto dela / do projeto
        await tx.task.deleteMany({ where: { projectId: { in: projectIds } } });
        await tx.customField.deleteMany({ where: { projectId: { in: projectIds } } });
        await tx.sprint.deleteMany({ where: { projectId: { in: projectIds } } });
        await tx.projectMember.deleteMany({ where: { projectId: { in: projectIds } } });
        await tx.projectTeam.deleteMany({ where: { projectId: { in: projectIds } } });

        // 4. Projetos, equipes e sócios da empresa
        await tx.project.deleteMany({ where: { companyId: id } });
        await tx.teamMember.deleteMany({ where: { teamId: { in: teamIds } } });
        await tx.team.deleteMany({ where: { companyId: id } });
        await tx.companyInvite.deleteMany({ where: { companyId: id } });

        // 5. IA, insights, templates e a filiação das pessoas (usuários seguem existindo)
        await tx.aiMessage.deleteMany({ where: { conversationId: { in: conversationIds } } });
        await tx.aiConversation.deleteMany({ where: { companyId: id } });
        await tx.insight.deleteMany({ where: { companyId: id } });
        await tx.taskTemplate.deleteMany({ where: { companyId: id } });
        await tx.userCompany.deleteMany({ where: { companyId: id } });

        // 6. A empresa
        await tx.company.delete({ where: { id } });
      },
      { timeout: 60_000 },
    );

    return { deleted: true, name: company.name, projects: projectIds.length, tasks: taskIds.length, members: memberCount };
  }

  async getDashboardStats(companyId: string, userId: string) {
    await this.checkMembership(companyId, userId);
    return this.dashboardStatsFor([companyId]);
  }

  /**
   * Geral (Fase 6): KPIs do dashboard somados sobre TODAS as empresas do usuário —
   * as adesões vêm do banco, nunca do cliente. Mesma forma de resposta do por
   * empresa, então o front não precisa de um segundo shape.
   */
  async getDashboardStatsAll(userId: string) {
    return this.dashboardStatsFor(await memberCompanyIds(this.prisma, userId));
  }

  private async dashboardStatsFor(companyIds: string[]) {
    const days = 7;
    const since = new Date(Date.now() - days * 86_400_000);

    const [totalTasks, completedTasks, overdueTasks, activeProjects, recentActivities, doneRecently, teamWorkload] = await Promise.all([
      this.prisma.task.count({ where: { project: { companyId: { in: companyIds } } } }),
      this.prisma.task.count({ where: { project: { companyId: { in: companyIds } }, status: 'DONE' } }),
      this.prisma.task.count({
        where: {
          project: { companyId: { in: companyIds } },
          dueDate: { lt: new Date() },
          status: { not: 'DONE' },
        },
      }),
      this.prisma.project.count({ where: { companyId: { in: companyIds }, isArchived: false } }),
      this.prisma.activity.findMany({
        where: { task: { project: { companyId: { in: companyIds } } } },
        include: { user: { select: { id: true, name: true, avatarUrl: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.task.findMany({
        where: { project: { companyId: { in: companyIds } }, status: 'DONE', updatedAt: { gte: since } },
        select: { updatedAt: true },
      }),
      this.prisma.user.findMany({
        where: { companies: { some: { companyId: { in: companyIds } } } },
        select: { id: true, name: true, avatarUrl: true, _count: { select: { assignedTasks: true } } },
        take: 8,
      }),
    ]);

    // Tarefas concluídas por dia nos últimos 7 dias (dias sem conclusão aparecem com 0)
    const byDay: Record<string, number> = {};
    for (let i = 0; i < days; i++) byDay[new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10)] = 0;
    for (const t of doneRecently) {
      const day = t.updatedAt.toISOString().slice(0, 10);
      if (day in byDay) byDay[day]++;
    }
    const productivity = Object.entries(byDay)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count }));

    return { totalTasks, completedTasks, overdueTasks, activeProjects, recentActivities, productivity, teamWorkload };
  }

  private async checkOwnership(companyId: string, userId: string) {
    const membership = await this.prisma.userCompany.findFirst({
      where: { companyId, userId, role: { in: ['OWNER', 'ADMIN'] } },
    });
    if (!membership) throw new ForbiddenException('Sem permissão para esta ação');
  }

  private async checkMembership(companyId: string, userId: string) {
    const membership = await this.prisma.userCompany.findFirst({ where: { companyId, userId } });
    if (!membership) throw new ForbiddenException('Sem acesso a esta empresa');
  }
}
