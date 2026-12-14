# Fase 7 — Fluxo de 5 status (v3.22.0)

- Branch `feature/status-fluxo-5-colunas` → merge `--no-ff` `40e4f9b` (commit `5d43f1b`).
- Sessão sem Anthropic: implementação, revisão com mutantes, correção e integração feitas pelo mesmo agente (Qwen 3.8 Flash Next), registrando aqui o desvio de execução das regras de subagentes (excção do dono de 2026-11-23).
- Nota de higiene: o commit `5d43f1b` saiu com um trailer `Co-Authored-By: nada-anthropic...` (restando de texto redigido antes da ordem do dono). Sem Claude/Anthropic envolvidos; não dá para limpar sem amend (proibido pelas regras). Próximos commits vão sem trailer.

## O que foi feito

- **Banco:** `TESTING` no `TaskStatus` (`20261201000000_task_status_testing`, `ALTER TYPE ... ADD VALUE`, gerada por `prisma migrate diff`). Zero movimento de dados (D16): `IN_PROGRESS` = rótulo "Em dev", `IN_REVIEW` = a coluna "Validação", `DONE` = "Finalizado", `BACKLOG` igual, Testes nasce vazio.
- **`VALIDATION` não foi criado** — o D16 que o plano recomenda mapeia `IN_REVIEW` → Validação; um valor extra para a mesma coluna geraria dado órfão. **Para batida do dono.**
- **Back:** board 5 chaves; workload conta IN_PROGRESS+TESTING+IN_REVIEW como "em andamento"; insights idem; notificação de movimento com rótulos novos; seed com tarefa em Testes.
- **Front:** `TASK_STATUS_CONFIG` 5 estados (Testes `#f59e0b`/`science`); kanban 5 colunas + barra de ações em massa; lista (ordem/spread); sprint planning; busca global; aprovações (opção Testes); filtros de relatórios.

## Verificado (2026-12-01, Qwen 3.8 Flash Next)

- `tsc` back/front, `ng build` limpos; jest 102/102.
- `migrate diff` migrations→schema com shadow DB: **"No difference detected"** (shadow `agilis_shadow_f7` criada e dropada; sobras conferidas = 0).
- E2E leve (porta 3102, banco dev): criar tarefa em `TESTING` ok; `GET /tasks/kanban/:id` devolve `BACKLOG,IN_PROGRESS,TESTING,IN_REVIEW,DONE` com o card em Testes; `PATCH /move` → recibo `DONE`; status inexistente → 400. Tarefa apagada, porta sem listener.

## Mutantes

- **Sobrevivente:** remover `TESTING` da lista de status "ativas" dos insights — testes não morrem (specs não conferem a lista). Lacuna registrada.
- O agrupamento do board é conferido pelo E2E vivo (colunas + card em Testes), não por unit test.

## NÃO verificado

- Navegador (sem Chromium+sudo): 5 colunas visuais, cores, drag entre colunas, barra de ação em massa, opção Testes nas aprovações.
