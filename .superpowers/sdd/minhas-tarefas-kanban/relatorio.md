# Fase 8 — Minhas Tarefas em Kanban (v3.23.0)

- Branch `feature/minhas-tarefas-kanban` → merge `--no-ff` `c63289f` (commit `58282b0`). develop após docs: `e999957`.
- Sessão sem Claude/Anthropic: implementação, verificação e integração pelo mesmo agente (Qwen 3.8 Flash Next), exceção do dono de 2026-11-23.

## O que foi feito

- Tela **Minhas Tarefas** saiu da lista e virou as 5 colunas do fluxo (Fase 7): Backlog, Em dev, Testes, Validação, Finalizado. Só tarefas em que o usuário é responsável, de todos os projetos da empresa ativa (ou das suas, no Modo Geral — Filtro da Fase 6 preservado).
- Arrastar → `PATCH /tasks/:id/move` (position calculado entre vizinhos) → **recibo** com o status persistido pela resposta do backend ("X está em Testes"). Erro: a lista recarrega e avisa em vez de fingir que moveu.
- Cartão compartilhado novo `app-kanban-card` (shared): prioridade, projeto, etiqueta da empresa (Geral), prazo com atrasado em vermelho. **Desvio do plano:** o plano sugere "extrair do kanban.component"; o cartão do kanban do projeto carrega bulk/sprint/bloqueio que não existem aqui — extrair seria refatoração fora do escopo e risco sem poder ver no navegador. Kanban do projeto ficou com o cartão dele; a Fase 9 reusa o `app-kanban-card`.
- Filtros por projeto, prioridade e nome; estado vazio por coluna; menu do cartão (Finalizar/Reabrir, Ver no Kanban, Excluir). O filtro de status da lista antiga saiu — a coluna agora É o status.

## Verificado (2026-12-01)

- `tsc` front e `ng build` limpos. Backend intocado nesta fase; o `PATCH /move` com os 5 status já foi testado vivo na Fase 7 (recibo DONE, inválido 400).

## NÃO verificado

- Navegador (sem Chromium+sudo): arrastar persiste e sobrevive a reload (o critério de pronto do plano pedia Chrome), 360/1280, claro/escuro, isolamento A/B visual.
