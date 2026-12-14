# Fase 12 — Base de dados e estatística (baseline) (v3.27.0)

- Branch `feature/estatisticas-base` → merge `--no-ff` `202e6f6` (commit `f185a8a`).
- Sessão sem Claude/Anthropic (Qwen 3.8 Flash Next), exceção do dono de 2026-11-23.

## O que foi feito

- **Histórico conferido (pré-requisito do plano):** `Activity` com `action='status_changed'` e `metadata {from,to}` já é escrito por todo `PATCH /tasks/:id/move` — é a fonte das métricas; nada novo precisou ser instrumentado.
- **Módulo `metrics`:** `GET /metrics/company` (empresa conferida por adesão; sem `companyId` = Modo Geral agregando pelas adesões — Fases 3 e 6) e `GET /metrics/project/:projectId`.
- **Por projeto** (a unidade do recálculo): tempo em cada coluna (p50/p85 dos segmentos FECHADOS; estadia aberta em DONE não polui), tempo de ciclo (criação → primeira chegada a DONE), paradas (7+ dias sem movimento — atividade renova), WIP por pessoa e por coluna (Em dev+Testes+Validação), taxa de atraso (concluída depois do prazo ou vencida viva; sem prazo fora da conta), retrabalho (transição para trás na ordem do fluxo — conta tarefa e transição) e anomalias por IQR de Tukey na estadia aberta da coluna (coluna com <4 fechados não inventa anomalia).
- **Baseline estatístico** (`stats.util`, puro): percentil com interpolação linear (igual ao método `linear` do numpy), média móvel, z-score (série constante → zeros, sem divisão por zero), IQR com mínimo de 4 pontos, regressão linear simples para tendência das últimas 8 semanas. Datas só por epoch (`hoursBetween`) — independentes de fuso.
- **Rotina BullMQ (`metrics-aggregation`):** `POST /metrics/refresh?companyId=` enfileira (jobId único por minuto/empresa) e cron horário enfileira todas; worker faz o **recálculo incremental**: projeto sem tarefa/atividade depois do `computedAt` do snapshot é relido do banco, não recompilado; projeto sem snapshot ou sujo é recalculado e gravado em `ProjectMetrics` (migration `20261201120000_project_metrics`, cascade na empresa); projeto apagado tem o snapshot apagado.
- **Agregado da empresa** usa as amostras cruas por projeto (percentil sobre todas as tarefas), não média de médias.

## Verificado (2026-12-01, Qwen 3.8 Flash Next)

- jest **143/143** (22 novos): casos de borda do plano — projeto vazio (zeros/nulls, sem NaN), uma tarefa só, tarefas sem data; ciclo conferido à mão (24h Backlog, 48h Em dev, 24h Testes, p50 ciclo 96h); atraso 0.5; WIP; parada de 11d vs. atividade que renova; IQR achando o zumbi; regressão exata; **mesmos números em TZ=UTC / America/Sao_Paulo / Asia/Tokyo**; incremental limpo (sem tocar nas tasks) / sujo por atividade / órfão apagado; empresa alheia morre antes de calcular; agregado cru ≠ média de médias.
- **Mutantes (3, todos mortos):** retrabalho invertido → teste do retrabalho falha; percentil sem interpolação (floor) → teste do numpy falha; incremental ignorando atividades → teste do sujo falha. Revertido com contagens conferidas, 22/22 de novo.
- `tsc` limpo.
- **E2E leve com 2 empresas (porta 3102, banco dev):** movimentos reais via `PATCH /move` criaram as Activities; métricas enxergaram: `rework=1` (de IN_REVIEW→BACKLOG, conferido à mão no `psql`), `byColumn` e WIP por pessoa corretos; `POST /metrics/refresh` enfileirou e o snapshot apareceu no banco com o p50 do Backlog batendo com a diferença de epoch das Activities; **isolamento A/B**: escopo A (8 tasks) sem a tarefa de B; escopo B só 1; Geral soma as duas (9 tasks/3 projetos); user2 sem adesão: escopo A 403 e Geral vazio. Limpeza: sobras=0 (tasks/projetos/empresa B/user2/snapshot órfão), chaves ok, porta 3102 sem listener, temporários apagados.

## NÃO verificado

- UI (a tela de gráficos é a Fase 14; a régua é consumida por API).
- O cron do worker no ambiente da VPS (aqui o processador rodou dentro do `npm run start` do E2E).
- Migração aplicada em banco de produção (só dev, como sempre; `migrate deploy` local com shadow conferida).
