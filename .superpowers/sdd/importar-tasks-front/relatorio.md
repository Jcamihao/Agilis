# Fase 11 — Importar tarefas: tela (v3.26.0)

- Branch `feature/importar-tasks-front` → merge `--no-ff` `e49d5f0` (commit `60286ea`).
- Sessão sem Claude/Anthropic (Qwen 3.8 Flash Next), exceção do dono de 2026-11-23.

## O que foi feito

- `ImportTasksService` (core): `downloadTemplate(csv|xlsx)` por blob autenticado (mesma técnica dos relatórios), `preview` e `commit` em multipart com `companyId`/`projectId` na query.
- `ImportTasksDialogComponent` (shared) com o fluxo inteiro numa peça só:
  1. **Destino (D8):** empresa ativa fora do Geral; no Geral o usuário escolhe (D4) e o projeto vem dela — a planilha nunca decide.
  2. **Arquivo:** input `accept=".csv,.xlsx"`, links dos modelos, aviso de que XLS legado não entra (D7) e das colunas aceitas.
  3. **Prévia (D10):** "X de Y linhas prontas", lista das recusadas com linha+motivo, `<details>` com as que entram. Nada gravou ainda.
  4. **Recibo:** "N criadas, M recusadas" + motivos; selo "já tinha sido importada — nada foi duplicado" quando vem `duplicateOf`.
- **Idempotência visível:** a chave (`crypto.randomUUID`) nasce ao escolher o arquivo e sobrevive ao "Voltar"; reconfirmar o mesmo arquivo devolve o recibo guardado. Erro na confirmação diz "confira a lista antes de repetir" — sem incentivar retry cego que duplicaria.
- Botão **"Importar tarefas"** no header da lista de Projetos; ao concluir, a lista recarrega.

## Desvio técnico registrado

Outputs `EventEmitter` como propriedade simples não resolveram o binding no build ( `$event` caiu como `Event` DOM); usei `@Output()` — que é o padrão do codebase (company-filter).

## Verificado (2026-12-01)

- `tsc` front e `ng build` limpos (template checado pelo build).
- E2E leve do caminho exato do front (porta 3102, banco dev): preview **com header `X-Company-Id`** (como o interceptor envia) → totais + `projectName=P-F11`; commit com uuid como chave → `imported=1 rejected=1` e recibo com a linha recusada ("Título: obrigatório"); `GET /imports/tasks/template?format=csv` 200 `text/csv` com Authorization (caminho do blob). Limpeza: tasks/projeto apagados (sobras=0), chaves Redis do usuário removidas, porta 3102 sem listener, temporários apagados.

## NÃO verificado

- Navegador (sem Chromium+sudo): abrir o diálogo, escolher arquivo real, estados claro/escuro, 360/1280 px (o critério de pronto do plano pedia Chrome real com CSV+XLSX).
- Fluxo visual de erro (arquivo >5 MB, XLS) — o backend já devolve a mensagem que o diálogo mostra por `error.error.message`; não exercitado na UI.
