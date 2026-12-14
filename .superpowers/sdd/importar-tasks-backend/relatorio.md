# Fase 10 — Backend de importação de tarefas (v3.25.0)

- Branch `feature/importar-tasks-backend` → merge `--no-ff` `8a0f311` (commit `29d74b2`).
- Sessão sem Claude/Anthropic (Qwen 3.8 Flash Next), exceção do dono de 2026-11-23.

## O que foi feito (D7/D8/D9/D10 como recomendado)

- Módulo novo `backend/src/task-imports/` (controller + service + csv.util + module registrado no app.module):
  - `GET /imports/tasks/template?format=csv|xlsx` — modelo com cabeçalhos em português (CSV com BOM e `;` para abrir direto no Excel pt-BR).
  - `POST /imports/tasks/preview` — valida e devolve totais + recusadas com motivo (D10); **não grava nada**.
  - `POST /imports/tasks/commit` — importa as válidas numa `$transaction` e devolve recibo (`imported/rejected/ids/rejectedRows`).
- **Destino da tela, nunca da planilha (D8):** `companyId` + `projectId` por query; empresa conferida por adesão (alheia = 403) e projeto tem de pertencer à empresa.
- **Limites (D9):** 5 MB (interceptor multer `memoryStorage` + checagem no service) e 1000 linhas; rate-limit 10/min preview, 5/min commit.
- **Tipo pelo conteúdo, nunca extensão:** magic bytes — `PK` = XLSX (exceljs, dependência que já existia); OLE `D0 CF 11 E0` = **XLS legado recusado explicando** (D7: SheetJS espera batida do dono — histórico de segurança do `xlsx`); XML/HTML disfarçado recusado; CSV com **parser próprio** (aspas escapadas `""`, `;`/`,` decidido na 1ª linha, BOM, CRLF) — sem dependência nova de propósito.
- **Mapeamento:** rótulos ("Validação", "Crítica"…) → enum antes do banco (fluxo da Fase 7); status/prioridade desconhecidos = recusa com motivo. Prazo `DD/MM/AAAA` com parse determinístico em UTC (mesmo valor em qualquer fuso) — 31/02/2026 morre com motivo. Responsável = e-mail de membro da empresa (senão recusa).
- **Idempotência:** chave obrigatória, estado no Redis `imports:tasks:<userId>:<chave>` (TTL 24h): `done` → devolve recibo guardado com `duplicateOf` (duplo clique não duplica); `running` → 409 "aguarde"; transação que falha → marca `failed` e orienta conferir antes de repetir (não repete por conta própria).

## Reparo encontrado na verificação

Rótulos eram **validados mas não mapeados** — `commit` de XLSX com "Validação" quebrou no Prisma (`Expected TaskStatus`, exposto como 409). `buildPlan` agora converte para enum, e um teste unitário novo cobre exatamente isso ("o banco nunca vê 'Validação'").

## Verificado (2026-12-01)

- jest 121/121 (14 novos em `task-imports.service.spec.ts`: delimitador/aspas, D10 com motivos por linha, datas em TZ=UTC/America/Sao_Paulo/Asia/Tokyo, XLS magic bytes, HTML, 5 MB, 1001 linhas, sem coluna Título, idempotência done→recibo, transação que falha→running/failed, rótulo→enum). `tsc` limpo.
- E2E leve vivo (porta 3102, banco dev): preview CSV (2 linhas: 1 válida, 1 recusada por e-mail de não-membro); commit CSV `imported=1 rejected=1`; retry **mesma chave** → `duplicateOf=k-f10` sem duplicar (conferido no banco); preview+commit XLSX reais → tarefa no banco `status=IN_REVIEW prio=CRITICAL due=2026-12-20`; retry chave XLSX idem; empresa alheia 403; template CSV (BOM+`;`) e XLSX baixados pelo HTTP. Limpeza: tasks/projeto apagados (sobras=0), chaves Redis removidas, porta 3102 sem listener, temporários `/tmp/opencode/f10-*` apagados.

## NÃO verificado

- Upload no navegador — é a Fase 11 (tela de importação).
- `.xlsx` exportado de verdade pelo Excel/LibreOffice com datas nativas e fórmulas (o gerado pelo exceljs cobre o caminho; `cell.text` com cache de fórmula tem fallback mas não foi exercitado).
- XLS legado (recusado por decisão D7, não por falha).
