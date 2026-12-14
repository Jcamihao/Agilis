# Fase 6 — Modo Geral (v3.21.0)

- Branch: `feature/empresa-modo-geral` → merge `--no-ff` na `develop` em `515d6db` (commit `babe18f`).
- D3/D4 implementados como recomendado no plano (marcados pra batida do dono).

## Como o Geral funciona

- **Geral = valor `ALL` no storage do front.** O header `X-Company-Id` NUNCA leva `ALL` para o backend; em Geral as telas de dados simplesmente **omitem `companyId`**, e o backend agrega a partir das **adesões no banco** (`common/company-scope.ts`). Cliente não escolhe escopo — só o filtro (um uuid real de empresa dele, validado pela Fase 3).
- `AuthService.currentCompanyId()` devolve `undefined` em Geral; `ActiveCompanyService.rawId/general` comandam a UI; topbar liga "Geral (todas)" (tique, sem "em breve").

## Backend (leitura agregada, etiqueta no payload)

- `tasks/my-tasks` sem companyId → `project.companyId IN adesões` + `project.company` no payload.
- `calendar?start&end` sem companyId → idem (iCal e "Próximas" continuam por empresa).
- `reports/tasks` sem companyId → escopo agregado + **coluna `company`** no csv/excel/json (sempre presente quando existe).
- Dashboard: `GET /companies/dashboard/aggregate` (antes de `:id/dashboard`), mesma forma da resposta; `getDashboardStats` passou a delegar ao `dashboardStatsFor(ids)`.
- Projetos: **já agregava** (findAll sem companyId) com etiqueta — zero mudança.

## Front

- `CompanyFilterComponent` (shared): só renderiza em Geral; escolher empresa → tela recarrega só com ela (query `companyId`).
- Dashboard/Minhas Tarefas/Calendário/Relatórios plugam filtro + etiquetas (chip no cartão de tarefa, prefixo `Empresa ·` no calendário, `(Empresa)` no seletor de projeto).
- **D3**: `companyRequiredGuard` em Membros/Equipes/Aprovações/Carga de Trabalho/Insights — em Geral a rota bloqueia com toast "escolha uma empresa".
- **D4**: criação de tarefa escolhe a empresa junto com o projeto (opções etiquetadas); Projetos já tinha seletor obrigatório.

## Verificado

- jest 102 (3 novos de escopo com mocks), tsc back/front, `ng build` limpo.
- E2E leve no dev com 2 empresas: etiqueta em my-tasks (`T-F6-B@F6 Segunda`), filtro isolando B, agregado somando as duas (9/3), relatório com coluna empresa, calendário agregado, **filtro com uuid alheio = 403**. Cleanup feito (empresa B pela API; sobras P-F6-A/T-F6-A apagadas — o recibo da exclusão não cobria empresa A, eram da A).

## NÃO verificado (conferência do dono)

- Navegador: visual do filtro/etiquetas, guard com toast,Geral no switch, coluna Empresa no arquivo exportado.

## Dívidas honestas

- "Próximas tarefas" do Calendário e iCal ficam vazios/indisponíveis em Geral sem filtro (são endpoints por empresa — decisão desta sessão, barata de estender depois).
- Produtividade/Time-tracking em Geral pedem filtro (toast) — só o de tarefas agrega.
- Dashboard em Geral mostra os KPIs somados mas a seção de Insights fica de fora sem filtro (insights são por empresa).
