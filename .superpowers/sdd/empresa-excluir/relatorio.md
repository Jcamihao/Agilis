# Fase 4 (adiantada) — Excluir empresa

Estado: **implementada nesta branch, NÃO mergeada na develop.** Executada fora de ordem
(antes da Fase 2 — remoções — e da Fase 3 — empresa ativa confiável), porque foi o primeiro
código pedido pelo dono após o HANDOFF novo; o merge espera a vez da fase (e a validação do
D1, que o plano registra como aberta).

## O que foi feito

- **Backend** — `DELETE /companies/:id` (`companies.controller.ts` + `companies.service.ts`):
  - Só OWNER (ADMIN recebe 403 — `findFirst` filtra `role: 'OWNER'`).
  - D1: bloqueia excluir quando é a única empresa de quem pede (400 com mensagem em
    português). Interpretação registrada: "última empresa do usuário" = a de QUEM PEDE;
    a empresa pode ter outros membros. Se o dono quis outro sentido, é uma linha.
  - Transação explícita folha→raiz (~25 `deleteMany` + `company.delete`, timeout 60s),
    sem reliance em cascade — funciona com ou sem FK, conforme decisão do plano.
  - Cobre as tabelas SEM FK para company: `notifications` (por `entityId` ∈ tasks/projetos/
    comentários/insights da empresa) e `activities` (por `taskId`/`entityId`).
  - Recibo: resposta traz `{ name, projects, tasks, members }`.
  - Deliberadamente preservados: `ai_usage_logs`, `product_events`, `error_logs`
    (instrumento do fundador, sem FK, invisíveis no app). Decisão a confirmar com o dono.
- **Front** — tela Empresas: botão vermelho "Excluir empresa" no modal **Gerenciar**
  (visível só para OWNER — `auth.user().companies[].role`), modal de confirmação com
  digitação exata do nome, toast com o recibo, remoção do cartão sem recarregar, e
  refresh do perfil quando a empresa excluída era a `companies[0]` (pré-D5; a Fase 5
  refaz isso sobre o `ActiveCompanyService`).
- **Sem bump de versão nem linha de changelog** — a versão da fase é definida quando ela
  entra na sequência (regra do plano: uma minor por fase a partir de v3.17.0).

## Desvios do texto da fase (a registrar antes do merge)

1. Ação no modal **Gerenciar**, não no "..." do cartão (o "..." abre o modal de edição).
   Mover para um dropdown no "..." é cosmético; fica para a execução da fase.
2. O plano manda "transação explícita, nunca um comando só" sem afirmar que faltam FKs —
   e bem: o schema TEM `onDelete: Cascade` de company para CompanyInvite, UserCompany,
   Team, Project, AiConversation, Insight e TaskTemplate (verificado lendo `schema.prisma`),
   então um `company.delete` sozinho limparia quase tudo por cascade. O delete explícito
   ordenado foi mantido de todo jeito porque é ele que protege `Notification` e `Activity`
   (sem FK para company, sobreviveriam apontando para itens mortos) e porque é a ordem de
   leitura humana que o plano pediu.

## Verificado

- 9 testes de unidade em `companies.service.spec.ts` (5 novos + bloqueio D1): ordem
  folha→raiz conferida, notificação plantada por entityId coberta, telemetria intocada,
  não-OWNER 403, última empresa 400.
- `tsc` back/front limpos; `ng build` de produção limpo.
- **E2E vivo** (API local 3102 + Postgres real): empresa com projeto/tarefa/comentário +
  notificação plantada sem FK; DELETE por não-dono → 403 sem tocar dados; DELETE pelo
  OWNER → 200 `{projects:1,tasks:1,members:1}`; banco depois: empresa/projetos/tarefas/
  comentários/atividades/notificações/membros = 0, usuário vivo, empresa semente intacta
  (18 tarefas antes e depois), `GET /companies` sem ela.

## NÃO verificado

- Navegador (sem libs de Chromium + sudo nesta máquina): botão visível só para OWNER,
  modal de digitação, toast do recibo, troca automática do chip quando a ativa é excluída.
- Comportamento sob concorrência (duas abas excluindo a mesma empresa) — sem testes de
  integração paralelos.
