# Fase 9 — Kanban da Equipe (v3.24.0)

- Branch `feature/kanban-equipe` → merge `--no-ff` `50afad8` (commit `7bd9012`). develop após docs: `6f3330a`.
- Sessão sem Claude/Anthropic (Qwen 3.8 Flash Next), exceção do dono de 2026-11-23.

## O que foi feito (D17/D18 como recomendado)

- **Back:** `GET /tasks/company-board/:status` — uma coluna do board da empresa, paginada (50/página, **teto 100** no serviço — `size=9999` vira 100), filtros projeto/equipe/responsável/prioridade; com `companyId` confere a adesão (403 alheio); sem `companyId` = Modo Geral agregando pelas adesões do banco (padrão da Fase 6); status fora do enum = 400 antes de tocar o banco; payload traz a empresa do projeto (etiqueta da Fase 6) e `companyId` (permissão no front).
- **Front:** item **"Kanban"** no grupo Principal da sidebar, rota `/kanban`; 5 colunas com **responsável no cartão** (`app-kanban-card` da F8 + `showAssignee`); filtros projeto/equipe/responsável/prioridade; "Carregar mais (N)" por coluna; em Geral sem filtro: selo "somando todas as empresas" + etiqueta de empresa no cartão + filtro por empresa (Fase 6).
- **D18 (front):** `canDrag` = OWNER/ADMIN da empresa da tarefa, ou responsável/criador; cartão bloqueado com tooltip; drop indevido recarrega e explica. **Desvio registrado:** travar D18 também no `PATCH /move` afetaria o Kanban do projeto (endpoint compartilhado, comportamento não pedido) — **pergunta aberta no HANDOFF para o dono**.

## Verificado (2026-12-01)

- jest 107 (5 novos em `tasks.company-board.spec.ts`: agregação por adesões sem companyId, conferencia de adesão com companyId, status inválido sem tocar banco, filtros no where, teto de página).
- `tsc` back/front e `ng build` limpos.
- E2E leve com 2 empresas (porta 3102, banco dev): coluna BACKLOG escopo A só `F9-A@Agilis Demo`; Geral soma `F9-A + F9-B` etiquetadas; IN_PROGRESS Geral só a de dev; status inválido 400; `companyId` alheio 403; `size=9999` → 100; user2 sem adesão: escopo A 403 e Geral total 0. Cenário removido (sobras=0), porta sem listener.

## NÃO verificado

- Navegador: arrastar real, bloqueio visual do D18 (tooltip/cursor), 360/1280, claro/escuro.
- Filtro por equipe com equipe real de 2+ membros (banco dev tem 1 usuário).
