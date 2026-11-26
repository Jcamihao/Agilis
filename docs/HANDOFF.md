# Handoff do Agilis

Última atualização: 2026-11-26. Escrito para quem nunca viu o projeto. Onde algo foi só presumido ou lido de sessões anteriores, o texto diz isso.

**Ponto de retomada imediato (2026-11-26, F1–F10 NA MASTER E NO REMOTO — v3.15.2):** o código das fases F1–F10 do plano `docs/plan-fases-2026-11.md` (v3.11.0 a v3.15.2 mais os docs da F10) está commitado, e `master` local = `origin/master` = `62609b8` (conferido com `git ls-remote` em 2026-11-26; esta sessão não fez push). A produção está na **3.10.4** (deploy verificado em 2026-11-16); não reconferi a produção, então não afirmo que a 3.15.2 esteja no ar. O próximo passo técnico é o deploy, só sob pedido explícito do dono: ele aplica 4 migrations (`20261125000001_remove_automations`, `20261125000002_password_reset`, `20261125000003_ai_usage_logs`, `20261125000004_deadline_conflict_insight`) e depende das chaves `RESEND_API_KEY` e `SELAH_IA_API_KEY`. Há trabalho de **outro agente** não commitado na árvore (`backend/prisma/schema.prisma` modificado e `backend/src/telemetry/` novo, conferido em 2026-11-26): não é desta sessão, não commitar sem saber do que se trata. O próximo passo comercial é a lista de 40 prospects (seção 5).

## 1. Projeto

O Agilis é um SaaS B2B multiempresa para equipes brasileiras acompanharem projetos, tarefas, prazos e responsáveis. Atende gestores de operações, PMOs, heads de produto e CTOs que hoje usam Trello, ClickUp ou planilhas. O princípio que mais pesa nas decisões é foco: só fica no produto o que melhora a gestão de projetos e a visão executiva com dados reais. Por isso foram removidos de propósito, e não devem voltar sem o dono pedir: Riscos, Centro de Operações, SLA, Gantt/dependências, Labels, status personalizados, Wiki, Centro de Processos, Webhooks, OKRs, Health Score, Auditoria, Métricas e widgets personalizáveis do dashboard. Chat em tempo real, Portal do Cliente e Intake saíram antes.

## 2. Repositório

- Caminho local: `/home/caminhao/coding/codeStage/Agilis`.
- Remoto: `git@github.com:Jcamihao/Agilis.git`.
- Branch principal: `master`. Hoje ela também é a branch de integração (ver o fluxo abaixo).
- **Estado do git (conferido em 2026-11-26 com `git ls-remote`, sem `git fetch`):** `master` local = `origin/master` = `62609b8`. O remoto tem 4 branches: `master`, `develop` (em `09cee0c`, o registro do deploy da v3.10.4; é ancestral da `master` e fica 11 commits atrás dela), `feature/docs-comerciais-sem-okr` e `fix/gitignore-graphify`. Não existe `develop` local. As tags locais terminam em `v2.7.0`: as versões 3.x não têm tag (conferido só nas tags locais).
- **Branch de trabalho:** nenhuma. Os commits das fases F1–F10 foram direto na `master`. Quem começar uma sessão deve conferir `git branch --show-current` e `git status` contra este bloco.
- **Fluxo de git do dono (o mesmo do Lumen):** antes de escrever código, criar `feat/<nome>` ou `fix/<nome>` a partir da `develop` atualizada e registrar aqui; mergear na `develop` com `--no-ff`; atualizar este handoff logo depois de cada merge; só mergear a `develop` na `master` (`--no-ff`) quando o dono pedir explicitamente. O Agilis ainda **não** segue esse fluxo (commits diretos na `master`, `develop` parada na 3.10.4). Adotá-lo é uma decisão aberta (seção 9); até lá, continuar commitando na `master` com caminhos explícitos, como foi feito.
- Convenção de commit: Conventional Commits em português, com a versão no assunto, por exemplo `feat!: remover Auditoria (v3.7.0)`. A versão sobe em `package.json` da raiz a cada commit (semver) e o `README.md` ganha uma linha no changelog. Os `package.json` de `backend/` e `frontend/` têm versões próprias e não são a versão do produto.
- Rodapé de commit: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Versão atual: código **3.15.2**; produção **3.10.4**. Migrations que o próximo deploy aplica: as 4 do ponto de retomada. A última migration da lista publicada na VPS é a `company_invites` (43 migrations no deploy de 2026-11-16).
- `graphify-out/`, `frontend/graphify-out/`, `.claude/settings.json` e `CLAUDE.md` estão no `.gitignore` (commit `817099d`; são gerados ou específicos da máquina do dono). `.superpowers/` continua não versionado, porque guarda os contratos das fases; decisão aberta.
- Regra do repositório compartilhado: outro agente commita e edita na mesma árvore. Nunca usar `--amend`, `reset`, `rebase`, `stash` ou `checkout` para desfazer; commitar com caminhos explícitos (`git add <arquivos>`), nunca `git add -A`. Se aparecer `index.lock`, esperar e tentar de novo.
- Últimos commits relevantes:
  - `62609b8` docs: alinhar docs e landing ao produto real v3.15.2 (F10).
  - `55c66bb` chip da empresa ativa no topbar (v3.15.2).
  - `c873135` buscas recentes no Ctrl+K (v3.15.1).
  - `14b7f36` Workload com navegação de semana (v3.15.0).
  - `d3b71cc` risco no Portfolio e insight de conflito de prazos (v3.14.0).
  - `27abc70` projeto de exemplo no onboarding (v3.13.0).
  - `4d69a15` medição de custo de IA por chamada (v3.12.1).
  - `056ecd6` recuperação de senha (v3.12.0).
  - `a09be86` remover Automações (v3.11.0).
  - `09cee0c` registro do deploy da v3.10.4 em produção (é também o topo da `origin/develop`).

## 3. Stack

- Backend: NestJS 10, TypeScript, Prisma 5 (migrations escritas por `prisma migrate diff`, nunca à mão), PostgreSQL 16, Redis 7 (cache e lista de tokens revogados), BullMQ só para a fila de e-mail, EventEmitter2 para eventos internos (`backend/src/events`).
- Frontend: Angular 20 standalone, signals, OnPush, Tailwind com variáveis CSS (temas claro/escuro), `@angular/cdk` (drag-drop do Kanban). Sem Angular Material, sem animations module.
- IA: serviço externo **SelahIA** (projeto irmão do dono). O Agilis chama `/v1/adapters/agilis/workspace/*` com chave própria (`SELAH_IA_API_KEY`, app `AgilisBack`). Toda IA de qualquer app do dono passa pelo Selah. Em produção a IA do Agilis está desligada (sem chave).
- E-mail: Resend em produção; sem chave cai num adapter Noop. O adapter SMTP e o `nodemailer` foram removidos na v3.6.0.
- Uploads: disco local do backend (`uploads/`), servidos em `/uploads`.

## 4. Como rodar, com armadilhas de ambiente

Variáveis de ambiente (só nomes; modelo em `backend/.env.example`): `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `PORT`, `API_PREFIX`, `CORS_ORIGIN`, `TRUST_PROXY` (opcional, número de proxies confiáveis na frente do backend; vazio = `req.ip` é o do proxy), `REDIS_HOST`, `REDIS_PORT`, `SELAH_IA_BASE_URL`, `SELAH_IA_API_KEY`, `SELAH_IA_SOURCE_APP`, `SELAH_IA_TIMEOUT_MS`, `MAIL_FROM`, `RESEND_API_KEY`.

- Subir tudo: `npm run install:all`, `npm run infra:up` (Postgres e Redis do `docker-compose.yml`), `npm run db:migrate`, `npm run db:seed`, `npm run dev`. O seed cria `admin@agilis.app` com senha de desenvolvimento; isso é só local e nunca pode existir em produção.
- Build e testes: `npm --prefix backend run build`, `npm --prefix backend test`, `npm --prefix frontend run build:prod`. Checagem de código morto: `npx tsc --noEmit -p tsconfig.json --noUnusedLocals --noUnusedParameters` (back) e `npx tsc --noEmit -p tsconfig.app.json --noUnusedLocals` (front; o aviso do `theme` em `app.component.ts` é proposital).
- Números mais recentes que EU verifiquei (v3.10.1): **73 testes de backend passando** (13 suítes), build de back e front limpos, bundle inicial 382,84 kB (limite 600 kB). O aviso NG8107 do `DashboardComponent` no build é antigo e inofensivo.
- Portas: neste computador `3000`, `3101` e `4200` são usadas por outros projetos/agentes (Hora H e o agente de responsividade roda `nest start --watch` do Agilis na `3101`). Para testar eu uso `3102` (backend) e `4399` (front estático com proxy de `/api`). Nunca derrubar processos que não subi; guardar o PID de cada um e matar só por ele. Nunca usar `pkill -f` nem `pgrep -f` (já derrubou o próprio shell duas vezes).
- Docker no WSL: o `docker` do PATH falha; usar `/mnt/c/Program Files/Docker/Docker/resources/bin/docker.exe`. O Docker Desktop precisa estar ligado. Containers do Agilis: `agilis-postgres` e `agilis-redis` (ligados agora). Há também `agilis-n8n`, `agilis-uptime` e `agilis-ollama` parados, restos de infra antiga que não são usados.
- Teste de UI real: Chrome do Puppeteer está em `/home/caminhao/coding/codeStage/Lumen/frontend/node_modules` (usar com `--no-sandbox`). O scratchpad da sessão é apagado entre interrupções, então scripts de teste devem ser recriados. Armadilhas: rótulos em CSS `uppercase` fazem `innerText` vir em maiúsculas (comparar em minúsculas); a página de login do app é `/auth/login`; `networkidle0` nunca chega no dashboard (usar `domcontentloaded` e uma espera).
- Banco de dev (`agilis_db`, no `agilis-postgres`): tem todas as migrations aplicadas, inclusive `20261107000001_company_invites`, e sem drift (verificado). Para testes com migrations do zero, criar banco descartável no mesmo container (`create database x`, `prisma migrate deploy`, `drop database x`).
- Grafo de código: `graphify-out/` foi montado em 2026-11-07 (2.764 nós). Rodar `graphify query "<pergunta>"` antes de buscar no código e `graphify update .` depois de mudar código.

## 5. Planos

- **Plano comercial** (fonte única: `docs/estrategia-founder-skills.md`): lista de 40 prospects, outreach, cinco conversas, até cinco pilotos assistidos, medição de retorno e objeções, e só então decidir onboarding, importador CSV, preço e cobrança. `docs/outreach-sequencia.md` tem a cadência de LinkedIn e `FOUNDER_CONTEXT.md` o ICP, a promessa e as restrições. Os três textos foram revisados em 2026-11-26 para a v3.15.2 (Automações saíram do produto; Campos Personalizados, Templates, Equipes e Aprovações ficam sob observação até o dia 60; recuperação de senha corrigida).
- **Plano técnico:** `docs/plan-fases-2026-11.md`. Fases F1–F10 concluídas (F2 e F4 têm pendências manuais do dono: convite ponta a ponta em produção e as chaves `RESEND_API_KEY`/`SELAH_IA_API_KEY`). Não há próxima fase planejada; o próximo passo técnico é o deploy, sob pedido do dono. A feature de convite por link/QR tem contrato em `.superpowers/sdd/convite-link/contrato.md`.
- **Decisões do dono nesta frente:** cortar escopo agressivamente (a sequência de remoções da seção 1), manter só gestão de projetos e tarefas, usar subagentes em tarefas grandes ou que mexem em back e front.

## 6. Onde parou

**Concluído e commitado em 2026-11-25/26: fases F1–F10 do plano `docs/plan-fases-2026-11.md` (v3.11.0 → v3.15.2 + docs). Estão na `origin/master` (`62609b8`, conferido em 2026-11-26); o deploy não foi feito (produção na 3.10.4).**
- `a09be86` **F1 v3.11.0** — Automações removidas (módulo, tela, enums, tabelas via `20261125000001_remove_automations`). Migration testada contra banco limpo com shadow DB (`migrate diff` fecha em "No difference detected").
- **F2** — convite: limite de tentativas confirmado vivo no código (30/min por IP em `preview`/`accept`); checklist de produção ficou pendente manual do dono.
- `056ecd6` **F3 v3.12.0** — recuperação de senha (token 32 B com hash sha256, 1 h, uso único, derruba sessões antigas; `20261125000002_password_reset`); testado vivo pelo autor do commit.
- `4d69a15` **F4 v3.12.1** — medição de custo de IA em `ai_usage_logs` + `GET /ai/usage`; chaves da VPS seguem pendentes do dono.
- `27abc70` **F5 v3.13.0** — onboarding "Criar com projeto de exemplo".
- `d3b71cc` **F6 v3.14.0** — coluna Risco no Portfolio (score de pesos declarados, selo "Onde agir" só para o pior ≥ 40) + insight `DEADLINE_CONFLICT` (3+ tarefas do mesmo responsável na janela de 7 dias; CRITICAL ≥ 5; `20261125000004_deadline_conflict_insight`). Validation desta sessão: migration aplicada em banco limpo, 3 testes de unidade novos, `generate()` exercitado contra Postgres real com dados sintéticos (título/severidade/metadata conferidos).
- `14b7f36` **F7 v3.15.0** — Workload com navegação de semana: `GET /workload?weekStart=YYYY-MM-DD` ancora a grade de 14 dias e a semana do tempo registrado (inválido → hoje, regex + parse); heatmap de 14 counts virou 1 query; 2 testes de unidade; API testada ao vivo (default, semana futura, passada e `lixo`).
- `c873135` **F8 v3.15.1** — buscas recentes no Ctrl+K (8 termos por usuário no `localStorage`, chips + limpar).
- `55c66bb` **F9 v3.15.2** — chip da empresa ativa no topbar (visível no mobile, onde a sidebar é gaveta).
- **F10 (este commit)** — FOUNDER_CONTEXT/README/estratégia alinhados ao produto real (Automações fora; observação até dia 60 documentada; recuperação de senha corrigida nos textos).
- Estado de verificação das fases F6–F9 desta sessão: `tsc` e build de produção dos dois lados limpos; 89 testes do backend passando. **Não verificado no navegador**: a máquina não tem libs do Chromium (sem sudo) e nenhum agente conseguiu abrir Chrome — conferir visualmente o badge de risco, as setas do Workload, os chips de busca recente e o chip da empresa quando houver ambiente.
- Ambiente deixado para trás: `docker compose up` de postgres+redis locais ligado, backend dev no 3102 e `ng serve` no 4200 (podem continuar; conferir `ss -ltnp` antes de subir outro). Banco local `agilis_db` migrado e com seed (`admin@agilis.app`).

**Concluído, commitado e publicado no GitHub: convite por link / QR code para a empresa ("equipe" na UI é a página Membros).**
- Contrato em `.superpowers/sdd/convite-link/contrato.md` (decisões: token aleatório de 32 bytes, só o hash sha256 vai ao banco; validade de 1, 7 ou 30 dias; entra como MEMBER; revogável; QR gerado no navegador).
- Backend (`2d6f32d`, v3.10.0): `POST/GET /invites`, `DELETE /invites/:id`, `GET /invites/:token/preview` (público), `POST /invites/:token/accept`, e `inviteToken` em `POST /auth/register`. Feito por subagente haiku, revisado por sonnet com teste vivo (13 passos) e 6 mutantes; eu conferi o código e rodei build e testes.
- Frontend (`4bffc25`, v3.10.1): aba "Link / QR code" em Membros, página pública `/convite/:token`, `?convite=` em login e cadastro. O revisor sonnet achou e corrigiu um bug grave: o QR não aparecia no bundle de produção (a lib `qrcode` é CommonJS e os nomes saem em `.default`); o dev não pegou porque só rodou `build`, sem navegador.
- Eu refiz o fluxo no navegador real contra o build de produção e banco descartável: link gerado pela UI, QR decodificado igual à URL, convidado novo se cadastra pelo link e fica com uma empresa só (MEMBER), token cru ausente do banco, token revogado dá 404.
- Não verificado: botão Compartilhar (headless não tem `navigator.share`), ADMIN que não é OWNER na aba de link, Android/iOS/Capacitor, corrida real de dois accepts simultâneos, limite de tentativas do accept.
- Sobras de `ponytail-review`: aplicadas em `463884e` (v3.10.5) — wrappers `createdAgo`/`joinedAgo` removidos (template chama `timeAgo` direto) e o mapeador `err?.error?.message || fallback` extraído para `frontend/src/app/core/utils/api-error.ts` (8 ocorrências em Membros, Login e Cadastro). `setValidity` com ternário e tipo `InviteValidityDays` já estavam aplicados na v3.10.4; o fallback `execCommand` do Copiar foi mantido por pedido do contrato.

**Concluído e commitado: responsividade mobile (v3.10.3).**
- Implementação isolada no frontend: menu lateral como gaveta abaixo de 1024 px, backdrop, conteúdo com largura total e ajustes de cabeçalhos/abas no Calendário, Insights, Lista, Relatório de Tempo e Planejamento de Sprints.
- Kanban recebeu a mesma adaptação sem tocar na lógica: cabeçalho e filtros quebram linha, ações continuam acessíveis e o quadro mantém apenas a rolagem horizontal local das colunas.
- O build de produção do frontend passou; os seis avisos NG8107 do Dashboard já existiam. A revisão visual real com Playwright em 390×844 confirmou sidebar fechada na carga (`x=-248`), conteúdo de 390 px, abertura/fechamento pelo backdrop e `main` sem overflow global no Calendário, Insights, Lista, Tempo, Sprints e Kanban. A API Agilis foi iniciada isolada em 3101 e o navegador de teste redirecionou as chamadas de desenvolvimento que apontam para 3000; o stream SSE foi abortado apenas no teste.
- Os servidores temporários de frontend (4301) e backend (3101) foram encerrados ao final. PostgreSQL e Redis locais continuam saudáveis.

**Concluído e commitado: convite somente por Link / QR code (v3.10.4).**
- O modal de Membros não oferece mais a aba ou formulário "Por e-mail". Para administradores, o único fluxo visível é selecionar a validade, gerar o link, copiar/compartilhar/baixar o QR e revogar links ativos.
- Removidos o formulário Reactivo e a chamada do frontend para `POST /users/company-members/invite`. A rota antiga do backend foi preservada por compatibilidade, mas ficou sem uso pela interface.
- Verificado no navegador real: o modal não exibe "Por e-mail", oferece "Gerar link", lista links ativos e não fez chamada ao endpoint legado. O build de produção passou; os seis avisos NG8107 do Dashboard já existiam.

**Produção (deploy feito e verificado em 2026-11-16): v3.10.4, commit `ecbfcf3`.** O deploy foi autorizado pelo dono. Estado verificado depois: 43 migrations aplicadas (a nova é `company_invites`), 0 migrations com falha, 0 `ERROR` no log do backend, 4 containers `agilis-*` saudáveis, `TRUST_PROXY=2` no container, front sem `localhost:3000`, páginas `/auth/login` e `/convite/<token inválido>` abrindo em Chrome real em 390 px sem overflow nem erro de JS. O rate limit passou a usar o IP do cliente (teste com `X-Forwarded-For` simulado: o 6º login do cliente A deu 429 e o cliente B deu 401). Não verificado: login real, convite ponta a ponta e QR em produção, porque o banco já tem 1 usuário e 1 empresa e não criei dados de teste; SSE pelo quick tunnel; IA continua desligada (sem chave).
- Rollback: tags `agilis-{backend,frontend}:pre-20261116-055528`, código anterior em `/root/Agilis.bak-20261116-055528`, dump `/root/backups/agilis-pre-deploy-20261116-055528.sql.gz`, compose anterior em `/root/agilis-infra/docker-compose.prod.yml.bak-20261116-055528`. A migration nova é aditiva.
- Layout na VPS: código em `/root/Agilis` (chega por `git archive`), infra em `/root/agilis-infra/` (`docker-compose.prod.yml` com `name: agilis`, `.env.production` com permissão 600 que nunca deve ser impresso, `first-deploy.sh`). Backend em `127.0.0.1:3040`, front em `127.0.0.1:4240`, vhost do nginx em `127.0.0.1:8240`. Acesso externo por quick tunnel da Cloudflare (`trycloudflare.com`, sem domínio próprio, serviço `agilis-tunnel` ativo desde 2026-11-07 sem reinício) atrás de uma "porta de entrada" por cookie secreto no nginx (`agilis-gate show` na VPS mostra o link com o segredo), com `limit_req` de 10 por minuto em login/cadastro. Receita de deploy que funcionou: dump, `docker tag` `:pre-<TS>`, `git archive` em `/root/Agilis-new`, trocar o diretório, rodar `first-deploy.sh` em segundo plano (o build passa de 2 minutos).
- O comando `agilis-url` está quebrado: lê a URL do journal do systemd e o journal já rotacionou a linha. Para saber a URL: `curl -s http://127.0.0.1:20241/quicktunnel` na VPS (endpoint de métricas do cloudflared). A URL só muda se o serviço `agilis-tunnel` reiniciar.

Fatos desta sessão que o próximo agente deve saber:
- v3.8.1 corrigiu um bug grave: o `angular.json` tinha perdido o `fileReplacements`, então o build de produção apontava para `http://localhost:3000/api/v1` e o login pelo navegador ficaria quebrado. Hoje o bundle usa `/api/v1` e tem 0 ocorrências de `localhost:3000` (verificado). Nunca reintroduzir.
- v3.9.3 trouxe rate limit real no login (5 por minuto por IP + e-mail) e cadastro (10 por minuto por IP), com `AuthThrottlerGuard` e mensagem em português no 429. Contador em memória (uma instância).
- v3.9.4 corrigiu `PUT /projects/:id`, que sempre devolvia 400 porque usava o DTO de criação (exigia `companyId`); novo `UpdateProjectDto` e `companyId` no corpo agora é recusado (fecha a brecha de mover projeto de empresa).
- v3.9.5: a edição de projeto existe só no modal de configurações do Kanban (o "..." do card em Projetos abre o Kanban com `?config=1`) e a criação de sprint só na página de Sprints.

## 7. O que falta

1. **Deploy da v3.15.2** (só sob pedido explícito do dono). Antes: backup do banco de produção, conferir as 4 migrations da seção 2 (a `remove_automations` apaga as tabelas `automation_rules` e `automation_executions`), definir `RESEND_API_KEY` (sem ela a recuperação de senha não envia e-mail e cai no adapter Noop) e, se a IA for ligada, `SELAH_IA_API_KEY`. A receita de deploy está na seção 6 (Produção).
2. **Pendências manuais do dono:** convite ponta a ponta em produção (F2) e as chaves da VPS (F4).
3. **Conferência visual no navegador** do que as fases F6–F9 entregaram: badge de risco, setas do Workload, chips de busca recente e chip da empresa (a máquina não tem as libs do Chromium).
4. **Plano comercial** (depende do dono): planilha de 40 prospects, cinco conversas, até cinco pilotos, medição na semana 2.
5. **Importador CSV** somente se a migração bloquear pelo menos três dos cinco pilotos. Preço, limites e cobrança só depois de evidência de uso.
6. **Trabalho do outro agente na árvore** (`backend/prisma/schema.prisma` e `backend/src/telemetry/`, não commitados): descobrir com o dono do que se trata antes de commitar ou descartar.
7. Pendência menor: limpar o aviso de parâmetros não usados no backend (`actor`, `companyId`, `context`, `configService` em `jwt.strategy`); não foi feito porque mexe em contratos.

## 8. Desafios e riscos

- **Endpoint legado de convite por e-mail continua quebrado, mas não é mais exposto pela interface.** `POST /users/company-members/invite` devolve 400 (`property email should not exist`) porque o DTO não tem validadores. Além disso, se funcionasse, criaria a conta com senha aleatória. A UI ainda oferece o papel VIEWER, que não existe no enum do banco. A rota foi preservada sem uso para evitar quebra de compatibilidade; removê-la é limpeza futura, não requisito do fluxo de convite.
- Recuperação de senha existe no código desde a v3.12.0 (master), **mas a produção (v3.10.4) ainda não tem** — até o deploy com `RESEND_API_KEY`, quem esquecer a senha lá fica trancado.
- A sessão do app é de **uma empresa só** (`user.companies[0]`); não há seletor de empresa. Quem já tem outra empresa e aceita um convite entra nela, mas o app continua na primeira; e num login seguinte sem `?convite=` a empresa ativa volta a ser a primeira (verificado no navegador). Limitação aceita no contrato; resolver exige um seletor de empresa.
- O token do convite viaja na URL (`/api/v1/invites/<token>/...`) e pode cair no log de acesso do nginx na VPS. O risco é baixo (log legível só por root), mas vale excluir esse caminho do access log, como já foi feito no SSE e no `/__gate/`.
- O contador do rate limit é em memória: reinicia com o backend e só vale para uma instância. Sem `TRUST_PROXY` correto, todos atrás do proxy dividem o balde do cadastro (10 por minuto no total). O login não sofre porque a chave inclui o e-mail. Quem varia IP por trás de proxy ainda pode testar senhas em contas diferentes; a defesa completa seria bloqueio por conta.
- O nginx da VPS já limita login/cadastro por `CF-Connecting-IP`; o limite do app é defesa extra.
- Não há prova no repositório de clientes, pilotos, receita ou outreach; confirmar fora do Git.
- Não existem importador Trello/CSV, controle de planos, assinatura ou cobrança. Medição de custo por chamada de IA existe desde a v3.12.1 (`ai_usage_logs`, agregação em `GET /ai/usage`), mas é estimativa por caracteres até o Selah devolver `usage` no adaptador. A landing mostra Starter, Business e Enterprise sem limites reais, e o e-mail `contato@agilis.app` e os planos são placeholders.
- Outro agente edita a mesma árvore; já houve colisão de porta (3101) e de arquivos. Conferir `git status` e `ss -ltnp` antes de subir servidor ou commitar.
- Cuidado ao rodar testes no mesmo diretório `dist/` enquanto o `nest start --watch` do outro agente está ativo: ele recompila e reinicia o servidor dele quando o `dist` muda.


**NÃO verificado** (registrado para não ser redescoberto):
- Produção depois de 2026-11-16: versão no ar, convite ponta a ponta, QR, login real, SSE pelo túnel.
- Navegador real para as fases F6–F9 (ver seção 7, item 3).
- Botão Compartilhar do convite (o headless não tem `navigator.share`), ADMIN que não é OWNER na aba de link, Android/iOS/Capacitor, corrida real de dois accepts simultâneos, limite de tentativas do accept.
- Números de teste: 73 testes de backend na v3.10.1 (verificado por mim) e 89 nas fases F6–F9 (relatado por outro autor, não reconferido nesta atualização do handoff).
- O estado do remoto foi conferido por `git ls-remote`, sem `git fetch`.

## 9. Decisões abertas do dono (perguntar, não decidir)

- Se a rota legada `POST /users/company-members/invite` deve ser removida numa limpeza futura. Hoje ela não é usada pela interface.
- Se `.superpowers/` (contratos das fases) deve ser versionado.
- Domínio próprio para o Agilis (hoje só o túnel `trycloudflare`).
- Ligar a IA em produção (exige chave do app `AgilisBack` no Selah, que é serviço ativo compartilhado; perguntar antes de tocar nele).
- Manter o ICP amplo de empresas de 10 a 60 pessoas ou estreitar por setor depois das primeiras conversas; qual cobrança manual aceitar de um piloto; qual tela é a experiência inicial de maior valor.
- Quando o convite por link existir, se um segundo papel (ADMIN) ou limite de usos por link vale a pena. Hoje o contrato diz que não.
- Adotar o fluxo de git do dono (`develop` + `feat/` e `fix/` + `--no-ff`, como no Lumen) ou seguir commitando direto na `master`. Se adotar: atualizar a `develop` (hoje na 3.10.4) a partir da `master`.
- Criar tags para as versões 3.x (as tags locais terminam em `v2.7.0`).
- Apagar as branches remotas `feature/docs-comerciais-sem-okr` e `fix/gitignore-graphify` (só se o dono pedir).

## 10. Regras do dono e convenções

- Ler `/home/caminhao/.claude/CLAUDE.md` inteiro antes de começar. Resumo: respostas curtas em modo caveman no chat (código, commits, docs e este arquivo ficam em prosa normal); toda resposta fecha com **Lista** das pendências planejadas, **Recomendação** e **Próximo passo** (um só); o dono tem TDAH, então ser assertivo, recomendar uma opção e explicar o porquê; separar "verifiquei" de "presumi".
- Nunca fazer push, deploy, envio de mensagem ou mudança externa sem pedido explícito. O dono pediu para deixar tudo sempre bem commitado, em commits separados e claros, mas push segue sob pedido.
- Nunca colocar segredo, chave, senha, token ou dado pessoal em arquivo, commit, memória ou chat. Segredo que o dono precisa fornecer entra por script que ele roda no próprio terminal, não pelo chat.
- Tarefa grande ou que mexe em backend e frontend: subagentes, um por vez. Dev com `model: "haiku"`, revisão e correção com `model: "sonnet"`, opus só se o dono pedir. Eu defino antes o contrato (arquivo compartilhado em `.superpowers/sdd/<fase>/contrato.md`), os subagentes não commitam, e no fim eu reviso tudo: diffs, build, testes, integração real no navegador e `ponytail-review`. Item de segurança sempre passa pelo revisor sonnet.
- Rodar build do front e do back ao fim de cada implementação. Ao mudar código, `graphify update .`.
- Padrões do código: Angular com `@if`/`@for` (não `*ngIf`/`*ngFor`), signals e OnPush; sem funções-seta em template; datas "só dia" em UTC (o `new Date(x).toLocale...` mostra o dia anterior no Brasil); migrations por `prisma migrate diff`; testes de backend sem `@nestjs/testing` (instanciar o service com Prisma mockado, ou subir um app Nest mínimo com `NestFactory` e chamar por `fetch`).
- A IA de qualquer app do dono passa pelo SelahIA, com prompt específico por app.
- **Git (padrão do dono):** commits separados, com caminhos explícitos; nunca `--amend` nem `reset`; se aparecer `index.lock`, esperar e tentar de novo; Conventional Commits em português; branch de trabalho a partir da `develop` atualizada; merge na `develop` com `--no-ff` e handoff atualizado logo depois; `develop` na `master` só a pedido explícito (silêncio ou "ok" genérico não valem); branch cujo PR foi aceito é apagada, local e remota; as demais branches mergeadas ficam no remoto até o dono pedir; nunca apagar branch remota sem pedido; se não conferiu o remoto com `git fetch`, dizer isso. Ver a seção 2 para o que o Agilis já cumpre.
- **Verificação (padrão do dono):** revisão com mutantes, integração real em contêiner descartável (`docker run --rm`, porta livre conferida com `ss -ltn`, tudo removido no fim), testes de data em UTC, America/Sao_Paulo e Asia/Tokyo, e uma seção "NÃO verificado" (seção 8).

## 11. Onde estão os detalhes

- Produto e changelog completo (v1.x a v3.15.2): `README.md`.
- Contrato da feature de convite: `.superpowers/sdd/convite-link/contrato.md` (pode ganhar as seções "Dúvidas do backend" e "Dúvidas do revisor do backend").
- Contrato da responsividade mobile (do outro agente): `docs/mobile-responsividade-contrato.md`.
- Contexto e plano comerciais: `FOUNDER_CONTEXT.md`, `docs/estrategia-founder-skills.md`, `docs/outreach-sequencia.md`. Skills de estratégia, GTM e outreach: `.claude/skills/`.
- Código de domínio: `backend/src/` (módulos; `invites/` concluído e publicado na v3.10.x); interface: `frontend/src/app/`; schema e migrations: `backend/prisma/`; infraestrutura local: `docker-compose.yml`.
- Mapa do código: `graphify-out/GRAPH_REPORT.md` e `graphify query`.
- Memória do dono sobre a VPS (layout, receitas de deploy, incidentes) e sobre este projeto: `/home/caminhao/.claude/projects/-home-caminhao-codeStage/memory/` (`reference_vps_prod.md`, `project_agilis.md`).
