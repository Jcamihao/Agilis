# Agilis — Plataforma de Gestão Operacional

Plataforma moderna de gestão operacional inspirada em ClickUp, Linear, Jira e Notion. Multi-tenant, full-stack.

## Stack

| Camada | Tecnologias |
|--------|------------|
| **Backend** | NestJS 10 · Prisma 5 · PostgreSQL · Redis · JWT |
| **Frontend** | Angular 20 · TailwindCSS · Angular CDK |
| **IA** | Selah IA (serviço interno da codeStage) — só no rebalanceamento do Workload; telas de IA saíram na v3.17.0 |
| **Infra** | Docker Compose · PostgreSQL · Redis |

## Início Rápido

```bash
# Setup completo (instala deps, sobe infra, roda migrations e seed)
npm run setup

# Desenvolvimento (backend + frontend simultâneos)
npm run dev
```

### URLs

| Serviço | URL | Credenciais |
|---------|-----|------------|
| Frontend | http://localhost:4200 | admin@agilis.app / Admin@123 |
| Backend API | http://localhost:3000/api/v1 | JWT Bearer |
| Swagger | http://localhost:3000/docs | — |
| Prisma Studio | `npm run db:studio` | — |
| Selah IA | `SELAH_IA_BASE_URL` (ex.: http://localhost:3010) | chave `AgilisBack` |

---

## Módulos e Funcionalidades

### Núcleo Operacional
- **Kanban Board** — drag-and-drop, 5 colunas fixas (Backlog, Em dev, Testes, Validação, Finalizado — v3.22.0), filtros, swimlanes
- **Lista de Tarefas** — view tabular com ordenação, filtros avançados, edição inline
- **Calendário** — views mês/semana/dia, tarefas por data de vencimento, exportação iCal (.ics)
- **Sprint Planning** — drag-and-drop de tarefas entre sprints, burndown chart SVG (ideal vs real)
- **Minhas Tarefas** — fila pessoal com filtros de status/prioridade

### Produtividade
- **Busca Global** (⌘K) — modal de busca universal: tarefas, projetos, membros, com as últimas buscas como sugestão
- **Ações em Massa** — seleção múltipla no kanban + barra flutuante (mover status, excluir)
- **Templates de Tarefa** — CRUD de templates corporativos, aplicar template no kanban *(no app, sob observação até o dia 60 do piloto)*
- **Recorrência de Tarefas** — DAILY/WEEKLY/BIWEEKLY/MONTHLY, cron diário recria tarefas DONE
- **Aprovações** — fluxo de aprovação com múltiplos aprovadores e etapas *(no app, sob observação até o dia 60 do piloto)*
- **Time Tracking** — apontamento de horas por tarefa + registro de ponto (entrada/saída)

### Inteligência & Analytics
- **Insights** — alertas automáticos (CRON horário): tarefas atrasadas, estagnação, backlog excessivo, tarefas urgentes sem responsável
- **Workload** — carga de trabalho por membro (14 dias), sugestão de rebalanceamento via IA

### Administração
- **Campos Personalizados e Equipes** — existem no app (módulo `custom-fields`, módulo `teams`, rota `/teams`), fora do discurso de venda e sob observação para corte com dado no dia 60 do piloto
- **Relatórios** (CSV / Excel / PDF) — Tarefas, Produtividade, Time Tracking

### Onboarding
- **Wizard de Primeiro Acesso** — 3 passos guiados: criar empresa → projeto → primeira tarefa, com opção "Criar com projeto de exemplo" (projeto "Primeiros passos" já populado para o Kanban acender no piloto)

---

## Estrutura do Projeto

```
Agilis/
├── backend/                    # NestJS API
│   ├── src/
│   │   ├── ai/                 # Cliente do Selah IA (Workload) + medição de custo
│   │   ├── auth/               # JWT + guards, recuperação de senha
│   │   ├── calendar/           # Calendário + exportação iCal
│   │   ├── companies/          # Multi-tenant
│   │   ├── insights/           # Insights CRON horário
│   │   ├── projects/           # Projetos + forecast
│   │   ├── reports/            # CSV/Excel: tarefas, produtividade, time
│   │   ├── search/             # Busca global
│   │   ├── sprints/            # Sprint planning + burndown
│   │   ├── task-templates/     # Templates reutilizáveis
│   │   ├── tasks/              # Kanban + bulk + recorrência
│   │   ├── time-tracking/      # Apontamento de horas + ponto
│   │   └── workload/           # Carga de trabalho da equipe
│   └── prisma/
│       ├── schema.prisma       # Modelo de dados completo
│       ├── seed.ts             # Dados demo
│       └── migrations/         # Histórico de migrações
│
├── frontend/                   # Angular 20
│   └── src/app/
│       ├── features/           # Páginas (kanban, dashboard, workload, …)
│       ├── shared/components/  # GlobalSearch, OnboardingWizard, …
│       ├── core/
│       │   ├── services/       # Services para todos os módulos
│       │   ├── models/         # Interfaces TypeScript
│       │   └── guards/         # AuthGuard
│       └── layout/             # Sidebar, Topbar, MainLayout
│
├── docker-compose.yml          # PostgreSQL · Redis
└── package.json                # Scripts raiz (dev, build, setup, …)
```

---

## Scripts Úteis

```bash
npm run dev              # Backend + Frontend simultâneos
npm run build:all        # Build completo
npm run db:migrate       # Rodar migrations pendentes
npm run db:seed          # Popular banco com dados demo
npm run db:reset         # Reset completo (perda de dados)
npm run db:studio        # Abrir Prisma Studio
npm run infra:logs       # Ver logs de todos os containers
```

---

## Versão

**v3.29.0** — Fluxo da empresa nos Relatórios, cartões de risco no Dashboard, previsão no mapa de calor.

Changelog:
- **v3.32.0** — Decisão D6 batida pelo dono: **DROP das tabelas `ai_conversations` e `ai_messages`** em migration própria e separada (`20261203000000_drop_ai_tables`, gerada por `migrate diff` com shadow DB, aplicada no dev e replanada em banco limpo — "No difference detected"). As duas tabelas nasceram sem uso na F2 (assistente removido) e estavam com 0 linhas (conferido antes do DROP). A exclusão de empresa para de limpá-las; `ai_usage_logs` e telemetria seguem preservados de propósito. *Irreversível — por isso a migration isolada.*
- **v3.31.0** — Decisão D18 batida pelo dono: o travamento de mover tarefa **desceu para o backend**. `PATCH /tasks/:id/move` agora exige ser OWNER/ADMIN da empresa ou responsável/criador da tarefa (regras lidas do banco, nunca do payload) — nos DOIS kanbans, pois o endpoint é compartilhado com o Kanban do projeto e o dono escolheu alinhar o comportamento (o front do Kanban da equipe já travava desde a F9). 6 testes novos; E2E vivo: member move alheia=403 com mensagem, move a própria e quando é responsável=200, owner move tudo=200.
- **v3.30.0** — Fase 15 (auditoria de tema claro/escuro, agora com navegador real): varredura de 8 rotas + modais nos dois temas achou e corrigiu seis famílias de defeito. (1) Textos "suaves" `text-slate-200/300` ficavam **ilegíveis no escuro** — nesse design system essas classes são papéis, e no escuro viram cores de *borda*; estados vazios de Minhas Tarefas e Kanban da Equipe incluídos, em 14 templates, agora `300/400` (o terciário dos dois temas). (2) "Vazão semanal" dos Relatórios ficava **em branco** com vazão zero: a comparação via `| json` nunca casava (o pipe indentava); hoje é helper `vazaoTotal()`. (3) Carga de Trabalho tinha **hex literais** (`#f8fafc`, `#dbeafe`…) no statusConfig e no heatmap — apagados no claro, clareando o escuro; viraram papéis `rgb(var(--c-*))` e funções `rgb(var(--f-*))` com alfa. (4) Fundos literais idem: painel do Kanban (`#fafafa`), hover das Notificações, pílula ativa do Calendário e filtros de Projetos. (5) O ícone `calendar_export` não existe na fonte e renderizava a ligadura crua no botão Exportar .ics → `calendar_month`. (6) O chip do Acesso Rápido ainda dizia "Insights IA" (pré-F2) → "Insights". Verificado com chromium headless: prints antes/depois nos dois temas, zero erro de console, `lang="pt-BR"` confirmado (o "mm/dd/yyyy" dos prints é o locale do navegador de teste, não o app).
- **v3.29.0** — Fase 14 (dashboards com as estatísticas): **Relatórios** ganham o bloco "Fluxo da empresa" (gráfico CSS puro, sem lib nova) com tempo em cada coluna (p50/p85), vazão das 8 últimas semanas com a tendência, WIP, taxa de atraso, paradas e retrabalho — cada número com a data do cálculo e o tamanho da amostra. **Dashboard e página de Insights** mostram os mesmos cartões: gargalo agora (com evidência e "por quê") e risco de atraso (top tarefas com probabilidade e fatores), com selo do modo (modelo/baseline/Selah) e estado vazio honesto quando falta dado. O mapa de calor da **Carga de Trabalho** ganha a coluna **+14d**: a previsão por pessoa do modelo com **tom distinto e borda tracejada** — previsão nunca se passa por realizado. Tudo respeita o filtro de empresa do Modo Geral.
- **v3.28.0** — Fase 13 (ML: gargalos e previsões, caminho local + Selah quando ele servir): `GET /ml/forecast` devolve risco de atraso **por tarefa** (probabilidade + os fatores que pesaram), gargalo com evidência e causa provável, previsão de carga 14 dias por pessoa (alimenta o mapa de calor da Fase 14) e as anomalias da Fase 12. O modelo é regressão logística determinística em TypeScript (treino sem sorteio, features padronizadas com as médias do treino) treinada com **separação por tempo** — o futuro nunca entra no treino — e avaliada contra o baseline (Brier/precisão registrados na resposta). **Regra de corte:** sem 20 tarefas com desfecho e 3 atrasadas + 3 no prazo, a rota devolve SÓ o baseline e diz `insufficient_data` com a conta. **D12:** a chamada passa pelo `selah-ai-client` (novo `forecast`, medido em `ai_usage_logs`); Selah desligado/sem chave/fora do ar → cai no caminho local sem derrubar a tela. *O Selah ainda não serve a rota de previsão (repo dele, fora deste plano) — até lá o modo efetivo é o local/baseline, e a resposta diz qual modo respondeu.*
- **v3.27.0** — Fase 12 (base estatística, baseline sem ML): `GET /metrics/company` (e `/metrics/project/:id`) devolvem, por empresa ou no Modo Geral, o que o histórico de status (`Activity`) permite saber sem achismo — tempo em cada coluna (p50/p85), tempo de ciclo de quem chegou a Finalizado, tarefas paradas (7+ dias sem movimento), WIP por pessoa e por coluna, taxa de atraso, retrabalho (tarefa que **voltou** de status) e anomalias por IQR (estadia aberta acima do bigote da coluna — com menos de 4 fechados a coluna não inventa anomalia). Tendência das últimas 8 semanas por regressão linear + média móvel + z-score. Tudo em epoch, nunca string local: os mesmos números em servidor de qualquer fuso (testado em UTC, América/São Paulo e Ásia/Tóquio). Recálculo **incremental** por projeto na rotina BullMQ `metrics-aggregation` (`POST /metrics/refresh`, cron horário): projeto sem movimento desde o último snapshot é relido, não recompilado; projeto apagado não deixa snapshot órfão. Percentil com interpolação linear (a mesma do numpy) para a Fase 13 poder ser comparada honestamente.
- **v3.26.0** — Fase 11 (importação de tarefas, tela): botão **Importar tarefas** na lista de Projetos abre o diálogo no fluxo da Fase 10 — destino (no Modo Geral você escolhe a empresa; fora dele é a ativa), arquivo (CSV/XLSX) com link dos modelos, **prévia com as recusadas por linha e motivo** antes de gravar qualquer coisa, e recibo final ("42 criadas, 3 recusadas" com os motivos). Reconfirmar o mesmo arquivo não duplica: a chave de idempotência nasce com o arquivo e o backend devolve o recibo guardado; erro na confirmação manda conferir a lista em vez de "tente de novo". XLS legado avisa para exportar como CSV/XLSX (D7).
- **v3.25.0** — Fase 10 (importação de tarefas, backend): `GET /imports/tasks/template` (modelo em CSV ou XLSX com cabeçalhos em português), `POST /imports/tasks/preview` (mostra válidas e **recusadas com motivo** — D10, não grava nada) e `POST /imports/tasks/commit` (importa as válidas numa transação e devolve recibo). A planilha nunca escolhe destino: empresa + projeto vêm da tela (D8). Limites 5 MB e 1000 linhas (D9), arquivo julgado pelo **conteúdo** (magic bytes), nunca pela extensão — XLS legado é recusado explicando a saída (D7 espera o dono decidir a dependência nova), HTML disfarçado idem. Datas DD/MM/AAAA com parse determinístico em UTC (mesmo valor em servidor de qualquer fuso) e 31/02 morre com motivo. Status/prioridade aceitam os rótulos novos ("Validação" → coluna de validação) e viram enum antes do banco. Responsável é e-mail de membro da empresa. Idempotência por chave no Redis: repetir a chave devolve o recibo guardado (duplo clique não duplica); falha no meio marca "confira antes de repetir". Rate-limit nas rotas. CSV parseado por parser próprio (sem dependência nova).
- **v3.24.0** — Fase 9 (Kanban da equipe, D17/D18 como recomendado): item **Kanban** no grupo Principal da sidebar, rota `/kanban`, com as tarefas de **todos os projetos da empresa ativa** nas 5 colunas e o responsável no cartão. Leitura paginada por coluna (`GET /tasks/company-board/:status` — 50 por página com "Carregar mais", teto de 100 no backend; empresa conferida por adesão, sem companyId = Geral somando as suas empresas com etiqueta e filtro). Filtros por projeto, equipe, responsável e prioridade. D18: OWNER/ADMIN arrastam qualquer tarefa; MEMBER só as que é responsável ou criou — cartão bloqueado com explicação no tooltip. *Nota: D18 foi aplicado no front (o `PATCH /move` do back é compartilhado com o Kanban do projeto e travá-lo mudaria comportamento que não foi pedido — pergunta para o dono no handoff).*
- **v3.23.0** — Fase 8 (Minhas Tarefas em Kanban): a tela saiu da lista e virou as 5 colunas do fluxo (Backlog, Em dev, Testes, Validação, Finalizado), só com tarefas em que você é o responsável, de todos os projetos da empresa ativa (ou das suas, no Modo Geral). Arrastar muda o status na hora e devolve **recibo** ("X está em Testes"); se o backend falhar a lista recarrega e avisa em vez de fingir que moveu. Cartão mostra projeto, prioridade e prazo (atrasado em vermelho), com etiqueta da empresa em Geral. Filtros por projeto, prioridade e nome; estado vazio por coluna; menu do cartão com Finalizar/Reabrir, Ver no Kanban e Excluir. O cartão virou componente compartilhado (`app-kanban-card`) — o Kanban da equipe (Fase 9) usa o mesmo; o Kanban do projeto manteve o cartão dele (checkbox de massa, sprint e bloqueio só existem lá — extrair aquilo seria refatoração fora do escopo, registrado para o dono). O filtro de status da lista antiga saiu: a coluna agora É o status.
- **v3.22.0** — Fase 7 (fluxo de 5 status, D16 como recomendado): `TESTING` entrou no enum `TaskStatus` por migration (`ALTER TYPE ... ADD VALUE`, gerada por `migrate diff`, "No difference detected" em banco limpo e no dev). Nenhuma tarefa mudou de valor — o que mudou foi o rótulo: `IN_PROGRESS` virou **Em dev**, `IN_REVIEW` virou **Validação** (o estágio de revisão já existia e continua sendo a coluna; Testes nasce vazio), `DONE` virou **Finalizado**. Os 5 pontos que enumeravam status acompanharam: board do Kanban (agora 5 chaves), Carga de Trabalho (Em dev+Testes+Validação contam como em andamento), Insights, notificações de movimento, e no front os configs de coluna/rótulos/cores em Kanban, lista, sprint planning, busca global, painel de aprovações (pode aprovar direto para Testes) e filtros de relatórios. Seed ganhou uma tarefa em Testes. *Nota: o plano dizia acrescentar `TESTING` **e** `VALIDATION`; `VALIDATION` não foi criado porque o D16 que o próprio plano recomenda mapeia `IN_REVIEW` → Validação — dois valores para a mesma coluna só criaria dado órfão. Decisão registrada para batida do dono.*
- **v3.21.0** — Fase 6 (Modo Geral): o switch agora aceita **Geral (todas)**. Nas telas de dados (Dashboard, Minhas Tarefas, Calendário, Relatórios — Projetos já agregava), a leitura vem de TODAS as empresas do usuário — o escopo é montado a partir das adesões no banco, nunca de lista do cliente — cada item chega etiquetado com a empresa e um filtro por empresa isola uma delas. O relatório de tarefas em Geral ganha a coluna Empresa; dashboard usa novo endpoint agregado (`/companies/dashboard/aggregate`). Telas de gestão (Membros, Equipes, Aprovações, Carga de Trabalho, Insights) exigem empresa específica: em Geral a rota é bloqueada com aviso (D3). Criar tarefa em Geral escolhe a empresa junto com o projeto (o projeto carregado é etiquetado — D4 satisfeito na forma). Testado vivo: duas empresas, etiqueta nos payloads (my-tasks/calendário/relatório), filtro isolando uma, agregado somando as duas, e empresa alheia no filtro = 403.
- **v3.20.0** — Fase 5 (switch de empresa no front): o chip da topbar virou switch — lista as empresas do usuário, marca a ativa com um tique, e trocar recarrega a aplicação com a nova empresa em todas as telas; "Geral (todas)" aparece listado e desabilitado até a Fase 6. A empresa ativa fica no `localStorage` por usuário (D2), o `AuthService.currentCompanyId()` passou a lê-la (as ~24 telas que pediam empresa passam a respeitá-la sem edição individual), um interceptor passou a mandar `X-Company-Id` em toda chamada (o backend confere desde a v3.18.0), e a tela Empresas mostra "Em uso"/"Inativa nesta sessão" com **Usar esta empresa** no menu "...". Excluir a empresa ativa (D5) limpa a chave e troca para a próxima.
- **v3.19.0** — Fase 4 (excluir empresa): `DELETE /companies/:id` só para o OWNER da empresa (ADMIN recebe 403), bloqueado quando é a última empresa de quem pede (D1), apagando tudo numa transação explícita folha→raiz — inclusive `Notification` e `Activity`, que não têm FK para a empresa e sobreviveriam apontando para tarefas mortas; telemetria e custo de IA preservados de propósito. A tela Empresas ganhou o item **Excluir empresa** no menu "..." do cartão (só para OWNER, ao lado de Editar), com confirmação digitando o nome exato e toast com o recibo (projetos/tarefas/membros apagados). Excluir a empresa ativa da sessão troca o perfil para a próxima (D5 adiantado; a Fase 5 refaz sobre o ActiveCompanyService). Verificado vivo em Postgres real: não-dono 403 sem tocar dado, delete limpa 100% dos resíduo, outra empresa e usuários intactos.
- **v3.18.0** — Fase 3 (empresa ativa confiável): a empresa da requisição agora pode vir do cabeçalho `X-Company-Id` — o backend confere a adesão e responde 403 quando é empresa alheia; sem o cabeçalho segue valendo a primeira empresa do usuário (padrão histórico até a Fase 5 mandar o cabeçalho em tudo). Um interceptor global passou a recusar (403) qualquer `companyId` no query ou body que não seja empresa do usuário — fecha de uma vez a confiança cega nos parâmetros que search, workload, calendar, insights, task-templates e reports tinham. Testado em banco descartável com dois usuários e duas empresas: isolamento A/B, query forjada, cabeçalho forjado (403, não 401) e cabeçalho próprio.
- **v3.17.0** — Foco pedido pelo dono (plano empresa-ativa, Fase 2): as duas telas e tudo que só elas usavam — front (`features/ia`, `features/portfolio`, `ai.service`, `portfolio.service`, rotas `/ia` e `/portfolio`, itens da sidebar, texto do onboarding), back (`GET /projects/portfolio` e os endpoints de IA chat/conversas/resumo/plano de ação/gargalos/brief) e a landing, que parou de prometer o que não existe. **Mantidos de propósito:** cliente Selah (Workload usa o rebalanceamento), medição de custo (`ai_usage_logs`, `GET /ai/usage`) e as tabelas `ai_conversations`/`ai_messages` vazias de uso — DROP só com decisão do dono (D6).
- **v3.16.1** — O menu "⋮" da lista de membros abre sem corte (continha `overflow-hidden` no contêiner). Correção de UI sem mudança de comportamento. *Obs.: este release foi commitado sem o bump de versão e sem esta linha — o registro foi restaurado depois; a versão em `package.json` estava defasada em 3.16.0.*
- **v3.16.0** — Instrumento do fundador (não é a auditoria da v3.7.0 de volta — nada disso aparece para o tenant). Três peças: (1) **Erros persistentes** — todo 5xx do backend e todo erro não tratado do front (ErrorHandler global) são gravados em `error_logs` com dedupe de 60s por assinatura, em vez de só no log do container; (2) **Eventos de uso** — os 4 módulos sob observação (Campos Personalizados, Templates, Equipes, Aprovações) mais convite e onboarding emitem eventos contados em `product_events` — é o dado que decide o corte no dia 60; (3) **Health check** `GET /api/v1/telemetry/health` (público, 200 = API + banco; 503 quando o banco cai) para o Kuma monitorar — uptime deixa de ser silêncio. Nova página **Diagnóstico** (só OWNER/ADMIN): erros agrupados por mensagem com contador e "visto há X", uso por módulo com última ocorrência, e IA consolidada. Migrations `20261126120000_add_telemetry`. Verificado vivo: dedupe, allowlist de eventos, agregação e health com banco em pé
- **v3.15.2** — O nome da empresa ativa ganhou um chip no topo (ao lado da busca), visível em todas as telas. Antes só aparecia na sidebar, que no mobile é gaveta fechada: no celular ninguém via em qual empresa estava. Limite conhecido segue: o app usa a primeira empresa do usuário, sem seletor
- **v3.15.1** — A busca global (Ctrl+K) abre mostrando as últimas 8 buscas do usuário como chips clicáveis (um clique refaz a busca) e botão "limpar". Ficam no `localStorage`, uma lista por usuário, sem servidor. Termos repetidos sobem para o topo em vez de duplicar
- **v3.15.0** — Carga de Trabalho ganha setas de semana anterior/próxima no Calendário de Vencimentos: a grade de 14 dias desloca de 7 em 7 dias (a API aceita `?weekStart=YYYY-MM-DD`; formato inválido ou data inexistente volta para hoje sem erro), o tempo registrado segue a semana pedida, e um botão "Hoje" aparece quando você saiu da janela atual. De quebra, o heatmap saiu de 14 `count` sequenciais por membro para 1 única query com bucketing em JS. Testes no limiar da âncora, na janela de tempo e no fallback de `weekStart` inválido
- **v3.14.0** — Portfolio ganha a coluna "Risco": score 0–100 por projeto com pesos declarados no código (tarefas atrasadas pesam 10 cada até 40; vencendo em ≤3 dias, 6 cada até 30; sem responsável, 5 cada até 20; +10 se progresso < 30% com 2+ atrasadas). A lista ordena por risco por padrão, só o pior (≥ 40) recebe o selo "Onde agir", e o KPI "Em risco" usa o mesmo limiar. Insight novo pelo cron de sempre: 3+ tarefas do mesmo responsável vencendo na mesma janela de 7 dias vira `DEADLINE_CONFLICT` (CRITICAL em 5+), apontando para o Workload. Migration `20261125000004_deadline_conflict_insight`
- **v3.13.0** — Onboarding ganha "Criar com projeto de exemplo": um clique cria "Primeiros passos" com 6 tarefas nas 4 colunas (prazos relativos para acender Insights/Portfolio), sprint Boas-vindas de 14 dias e descrição dizendo que é exemplo. Meta: piloto chega ao Portfolio populado em menos de 2 minutos. Tudo editável/apagável como qualquer projeto real
- **v3.12.1** — Medição de custo de IA (pré-requisito da franquia): cada chamada bem-sucedida ao Selah IA passa a registrar em `ai_usage_logs` a feature, o tamanho do request e da resposta (tokens estimados por chars/4 até o Selah devolver `usage`). Nova rota `GET /ai/usage?companyId&months` (só OWNER/ADMIN) com agregação por mês. Falha na medição nunca derruba a resposta de IA. Migration `20261125000003_ai_usage_logs`
- **v3.12.0** — Recuperação de senha: "Esqueci minha senha" no login leva a `/auth/recuperar-senha`; o e-mail (Resend, ou Noop em dev) traz link de 1 hora para `/auth/redefinir-senha/:token`. Token de 32 bytes com só o hash sha256 no banco (pattern do convite), um link válido por usuário, uso único, e a redefinição derruba todas as sessões emitidas antes (`tokensInvalidBefore` na validação JWT). `POST /auth/forgot-password` sempre 202 (não revela cadastro) e 5/min por IP+email; `POST /auth/reset-password` 10/min por IP. Migration `20261125000002_password_reset`. Testado vivo: reset→senha nova entra→senha velha 401→replay 400→sessão antiga 401
- **v3.11.0** — Automações removidas do produto (corte YAGNI: motor de regras sem tração no ICP, `SEND_EMAIL` falhando em silêncio sem chave, suporte caro para fundador solo). Saem o módulo `automation` (controller/service/engine/cron), a tela `/automations`, os tipos de banco (`automation_rules`, `automation_executions`, enums) e a notificação `AUTOMATION_TRIGGERED`. Notificações nativas (atribuição, prazo, atraso, menção, convite) e o e-mail via Resend continuam. Migration `20261125000001_remove_automations`
- **v3.10.5** — Limpeza da revisão do convite por link/QR (sem mudança de comportamento): wrappers `createdAgo`/`joinedAgo` removidos (o template usa `timeAgo` direto) e as 8 ocorrências do mapeador `err?.error?.message || fallback` concentradas em `core/utils/api-error.ts` (Membros, Login e Cadastro)
- **v3.10.4** — Convite por e-mail removido da interface de Membros. Administradores agora usam somente Link / QR Code: escolhem validade, geram, copiam, compartilham, baixam o QR e revogam links ativos. A rota legada foi preservada sem uso pela interface.
- **v3.10.3** — Responsividade mobile: sidebar vira gaveta abaixo de 1024 px, com backdrop e conteúdo usando toda a largura. Calendário, Insights, Lista, Relatório de Tempo, Planejamento de Sprints e Kanban reorganizam cabeçalhos, filtros e ações para 390 px; apenas abas e colunas do Kanban usam rolagem horizontal local quando necessário.
- **v3.10.2** — Só docs: handoff atualizado com o convite por link concluído (registro restaurado em 2026-12-03, junto da tag).
- **v3.10.1** — Convite por link / QR code na tela: em Membros → Convidar Membro, aba "Link / QR code" (padrão para admin) gera o link com validade de 1, 7 ou 30 dias, mostra o QR (gerado no navegador, com Copiar, Compartilhar e Baixar PNG) e lista os links ativos com Revogar. Nova página pública `/convite/:token` (entrar na equipe se logado; criar conta ou entrar se não). Login e cadastro entendem `?convite=`: o cadastro não pede nome de empresa e o novo usuário entra como Membro. Limitação conhecida: o app usa a primeira empresa do usuário, sem seletor; quem já tem outra empresa entra na convidada, mas a sessão continua na primeira. A aba "Por e-mail" segue como estava (quebrada no backend)
- **v3.10.0** — Convite por link (API): admin da empresa gera link com validade de 1, 7 ou 30 dias (`POST /invites`), lista e revoga (`GET /invites`, `DELETE /invites/:id`); quem abre vê o nome da empresa sem login (`GET /invites/:token/preview`) e entra como Membro (`POST /invites/:token/accept`, idempotente); `POST /auth/register` aceita `inviteToken` e o novo usuário entra na empresa do convite sem criar empresa própria. O banco guarda só o hash sha256 do token. Migration `20261107000001_company_invites`. A tela (link, QR code e página de aceite) vem no próximo commit
- **v3.9.6** — Só docs: handoff atualizado com o convite por link em andamento (registro restaurado em 2026-12-03, junto da tag).
- **v3.9.5** — Menos telas duplicadas: a edição de projeto passa a existir só no modal de configurações do Kanban (o ícone "…" do card em Projetos agora abre o Kanban já com esse modal, via `?config=1`) e a criação de sprint só na página de Sprints (sai o modal "Nova Sprint" do Kanban; o link "Sprints" continua no menu "Mais"). Remove ~150 linhas de template e lógica repetidas
- **v3.9.4** — Correção: salvar a edição de um projeto (nome, descrição, cor) sempre devolvia 400, nas duas telas que editam, porque `PUT /projects/:id` validava o corpo com o DTO de criação, que exige `companyId`. Novo `UpdateProjectDto` (campos opcionais, sem `companyId`/`teamId`/`teamIds`). Efeito de segurança: `companyId` no corpo agora é recusado, então um projeto não muda de empresa por essa rota
- **v3.9.3** — Freio de força bruta no login: `POST /auth/login` aceita 5 tentativas por minuto por IP + e-mail (a conta atacada trava, outras contas no mesmo IP não) e `POST /auth/register` 10 por minuto por IP; excedeu → 429 com mensagem em português. Novo env opcional `TRUST_PROXY` (nº de proxies confiáveis na frente do backend); vazio = `req.ip` é o do proxy. Contador em memória (1 instância). Antes o `ThrottlerModule` estava importado sem nenhum guard e não limitava nada
- **v3.9.2** — Só docs/chore: founder-skills do projeto em .claude/skills (registro restaurado em 2026-12-03, junto da tag).
- **v3.9.1** — Só docs: contexto do fundador, estratégia e sequência de outreach (registro restaurado em 2026-12-03, junto da tag).
- **v3.9.0** — Dashboard fixo: saem os widgets personalizáveis (ligar/desligar, reordenar por arrastar, resetar), o módulo `dashboard-widgets` com 5 rotas e a tabela por usuário. Três dos cards eram cópia do que `GET /companies/:id/dashboard` já devolvia; o gráfico de 7 dias e a carga da equipe passaram para essa mesma rota (com teste). Migration `20261015000002_remove_dashboard_widgets` apaga `dashboard_widgets` e o enum `WidgetType`
- **v3.8.1** — Correção de deploy: o `angular.json` perdeu o `fileReplacements` da configuração `production` (commit e172678), então `npm run build:prod` empacotava o `environment.ts` de dev e o navegador chamaria `http://localhost:3000/api/v1`. Agora o build de produção usa `environment.prod.ts` (`/api/v1`, relativo, atrás do proxy)
- **v3.8.0** — Remoção da página de Métricas (módulo, tela `/metrics` e item do menu): repetia taxa de conclusão e atrasos que o Dashboard e o Portfolio já mostram, e o card "Saúde dos Projetos" exibia um "+X% vs. mês anterior" que não vinha de dado nenhum (era `taxa − 89`). Sem migration (não havia tabela própria)
- **v3.7.0** — Remoção da Auditoria (módulo, tela `/audit`, relatório e item do menu): só 2 pontos do código gravavam no log (criar tarefa e mudar status), então a tela mostrava quase nada apesar de prometer "log completo". Sai também o item "Auditoria completa" do plano Enterprise da landing. Migration `20261015000001_remove_audit_log` apaga `audit_logs` e o enum `AuditAction`
- **v3.6.0** — Enxugamento: adapter SMTP e `nodemailer` saem (produção usa Resend; sem `RESEND_API_KEY` o e-mail cai no adapter Noop), `axios` vira `fetch` nativo no cliente do Selah IA, `date-fns` sai do backend (calendário usa `Date`) e o `members` reaproveita o `timeAgo`. 17 imports/variáveis sem uso removidos. Sem migration
- **v3.5.0** — Remoção do Health Score (score A/B/C/D por projeto, cron noturno, tela `/health-score`, card do dashboard, coluna do Portfolio e card da landing). O sinal de saúde já existe de forma mais direta em Insights (atrasos, estagnação, backlog) e no % de progresso/atrasos do Portfolio. Migration `20261014000006_remove_health_score` apaga `health_scores` e o enum `HealthEntity`
- **v3.4.0** — Remoção de OKRs e Metas (Objectives, Key Results e vínculo com tarefas): módulo, tela, relatório, coluna "OKR" do Portfolio e atalho do dashboard saem; migration `20261014000005_remove_okrs` apaga `objectives`, `key_results` e `key_result_tasks`
- **v3.3.3** — Banco idêntico ao schema do Prisma pela primeira vez: `task_templates.priority` (era `text`, o model declara o enum `Priority`) convertida com fallback seguro para `MEDIUM`, e `updated_at` sem default. Removido o script `lint` do frontend (não havia target no angular.json)
- **v3.3.2** — Infra enxuta: n8n e Uptime Kuma saem do docker-compose (nenhum código falava com eles; o n8n só fazia sentido com os webhooks removidos), junto com os scripts `n8n:*`, `uptime:*` e os `evolution:*` (que já apontavam pra um serviço inexistente) e as menções a MinIO (uploads são em disco local). O compose agora sobe só PostgreSQL, Redis, backend e frontend
- **v3.3.1** — Auditoria pós-remoções: 9 métodos de service sem chamador (presença do Redis do Chat, e-mail, notificações, métricas por usuário), 12 dependências (stack Karma/Jasmine sem nenhum teste de frontend, supertest, @nestjs/testing, ts-loader, swagger-ui-express, platform-browser-dynamic), 12 `.scss` vazios e chaves JWT de refresh sem uso. Correção: o evento `comment.created` era escutado (automações e notificações) mas nunca emitido; agora o `CommentsService` o emite, então automações com gatilho "comentário criado" passam a disparar
- **v3.3.0** — Remoção de Wiki de Projetos, Centro de Processos e Webhooks (editor de documentos, fluxos BPM/checklist e integrações de saída fora do escopo de gestão de tarefas) e das 9 dependências Tiptap, que ficaram sem uso. Fila BullMQ de webhooks removida; a de e-mail permanece
- **v3.2.3** — O painel de notificações do topbar fecha ao clicar fora e com Escape. O "clique fora" era uma div fixed inset-0, mas o header tem backdrop-filter, que cria contexto de empilhamento e prende elementos fixed dentro da barra — clicar na página não fechava o painel. (registro restaurado em 2026-12-03, junto da tag)
- **v3.2.2** — Vídeo da landing em bumerangue sem travar, via arquivo ida+volta: o reverse em JS (decrementar currentTime a cada frame) travava porque cada seek para trás decodifica a partir do keyframe anterior — pesado demais a 60 fps em 4K. (registro restaurado em 2026-12-03, junto da tag)
- **v3.2.1** — Correção de build que quebraria a imagem: prisma/seed.ts entrava na compilação e deslocava a raiz do output para dist/src/main.js, enquanto o CMD do Dockerfile e o start:prod rodam node dist/main. (registro restaurado em 2026-12-03, junto da tag)
- **v3.2.0** — Fim da auditoria ponytail: remoção de Labels e de Status Personalizados (dava pra criar, mas nenhuma tarefa podia usar), da aba "Geral" placeholder em Configurações do Projeto, de 17 rotas/métodos sem chamador (okrs summary/link, time-tracking active/my-log/update, métricas me/team, forecast por projeto, audit por entidade, custom-fields em lote, IA resumir tarefa/sugerir responsável, health-score por escopo, webhooks/events) e de 3 colunas nunca usadas
- **v3.1.1 a v3.1.4** — Remoção de 18 dependências sem uso, Angular Material (menu do usuário virou dropdown nativo; CSS global 157 kB → 65 kB), código morto e helpers de formatação unificados em `core/utils/format.ts`
- **v3.0.0** — O assistente de IA migra do Ollama direto para o Selah IA: removidas toda chamada direta ao Ollama (fetch, container do compose, scripts ollama:*) em favor de um cliente do Selah (SELAH_IA_BASE_URL/API_KEY, SOURCE_APP=AgilisBack). (registro restaurado em 2026-12-03, junto da tag)
- **v3.1.0** — Remoção de Gestão de Riscos, Centro de Operações, SLA e Gantt/Dependências entre tarefas (escopo focado em PM; SLA duplicava o sinal de "tarefa atrasada" sob outro nome, dependências nunca tinham UI de criação). Insights replanejado: regra de SLA trocada por "tarefa urgente sem responsável"; Health Score e Dashboard param de reimplementar a lista de Insights e passam a linkar pra ela. Relatórios e Auditoria deixam de ter uma versão duplicada mais fraca dentro de Métricas
- **v2.5.0** — Remoção de Chat em tempo real, Mural/Announcements e HR (escopo focado em PM, sem intranet/RH)
- **v2.4.0** — Remoção de Telegram, Portal do Cliente, Intake Forms e Wiki Corporativa (escopo focado em PM, sem intranet/RH/agência)
- **v2.3.2** — Correção de mapeamento Prisma (`@map`) em colunas de migrations manuais
- **v2.3.1** — Mensagens de erro genéricas na API, correção de mapeamento de `notifPreferences`
- **v2.3.0** — Portfolio Executivo, Burndown Chart SVG, Delivery Forecast, Brief Estratégico IA
- **v2.2.0** — Reports (Time Tracking + OKRs + PDF), iCal Export, Onboarding Wizard
- **v2.1.0** — Busca Global (⌘K), Ações em Massa, Templates de Tarefa, Recorrência, Gantt Dependencies
- **v2.0.0** — Sprint Planning, Gantt, Time Tracking, SLA, Automações, Workload, OKRs, Health Score, Insights, Webhooks, Chat, Wiki, Feed, HR, Portal do Cliente
- **v1.x** — Kanban, Auth, Dashboard, Projetos, Equipes
