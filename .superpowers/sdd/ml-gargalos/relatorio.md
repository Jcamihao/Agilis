# Fase 13 — Modelo de ML: gargalos e previsões (v3.28.0)

- Branch `feature/ml-gargalos` → merge `--no-ff` `387a017` (commit `65bdf21`).
- Sessão sem Claude/Anthropic (Qwen 3.8 Flash Next), exceção do dono de 2026-11-23.

## O que foi feito

- **`GET /ml/forecast`** (escopo da Fase 3/6: `companyId` conferido por adesão; sem `companyId` = Geral). Devolve, com `mode` explícito (`selah` | `model` | `baseline`):
  - **risco de atraso por tarefa viva** — probabilidade + top 3 fatores com direção ("aumenta"/"diminui");
  - **gargalo** — coluna parada / coluna mais cheia / pessoa concentrada, com evidência numérica e causa provável (D13-a);
  - **carga 14 dias por pessoa** — WIP atual vs ritmo das últimas 8 semanas, `overloaded` (alimenta o mapa de calor da Fase 14) (D13-c);
  - **anomalias** da Fase 12 (D13-d);
  - **avaliação registrada** na resposta: `modelBrier` vs `baselineBrier`, `modelAccuracy` vs `baselineAccuracy`, `beatsBaseline`, `testSize`, `trainRate` (D13-b).
- **Modelo:** regressão logística em TypeScript puro (`ml.model.ts`) — determinística (pesos iniciam em zero, sem sorteio), padronização com as estatísticas do TREINO, L2 sem penalizar bias. Escolha honesta para amostra miúda: coeficiente que se explica > árvore que impressiona.
- **Separação por tempo** (`temporalSplit` por epoch do prazo): treina no passado, testa no futuro — o futuro nunca entra no treino (critério do plano).
- **Regra de corte do plano:** sem 20 tarefas com desfecho conhecido (concluídas, ou vencidas e vivas) com ≥3 atrasadas e ≥3 no prazo → `mode: baseline` + `reason: insufficient_data` + a contagem na resposta. O baseline (taxa histórica constante) é a régua.
- **D12 (Onde roda):** o Agilis chama pelo **único** cliente (`selah-ai-client`, método `forecast` novo na rota `…/workspace/forecast`), uso medido em `ai_usage_logs` (`feature='ml-forecast'`). Qualquer falha do Selah (desligado, sem chave, timeout, 500) → caminho local, **a tela nunca cai**.
- **Antifraude metodológica:** a taxa de atraso do baseline NÃO entra como feature (vetor zera a coluna) — o modelo não decora o baseline; e o agregado de risco usa as tarefas com desfecho conhecido, nunca as incompletas.

## Pendência registrada (era a "provavelmente travado" do combinado)

**O Selah IA ainda não serve a rota de previsão.** Construí-la é mexer no repo `SelahIA` (outro produto do dono, fora deste plano) e exige chave nova em `SELAH_APP_KEYS` que só o dono gera. Até lá o modo efetivo é o local/baseline — e a resposta diz qual modo respondeu. Nada no Agilis quebra quando o Selah assumir.

## Verificado (2026-12-01, Qwen 3.8 Flash Next)

- jest **155/155** (12 novos): treino determinístico (mesmos pesos); direção aprendida (prazo curto + retrabalho > prazo longo); **no teste em futuro separado o modelo bate o baseline em Brier** (dado sintético com sinal, seed fixa); cada ramo do corte (total, positivos, negativos); 403 de empresa alheia ANTES de qualquer consulta; Geral pelas adesões; modo `selah` mede uso em `ai_usage_logs`.
- **Mutantes (3, mortos):** corte flexível (só o total afrouxado) → mata com o teste novo de "positivos bastam mas total não"; gargalo sortado ao contrário → mata; split com tempo invertido → mata o teste do futuro. Higiene: um mutante preliminar (ceil no corte) era **inválido** (ceil==floor em 35) e foi trocado; o teste inicial de corte não mordia o mutante (caía em outro ramo) e foi refeito.
- `tsc` limpo.
- **E2E leve vivo (porta 3102, banco dev, Selah desligado de propósito):** `GET /ml/forecast?companyId=A` → `mode=baseline reason=insufficient_data amostra=0` (dev não tem desfecho com prazo — honesto), com gargalo (`pessoa(3)`) e carga 14d povoados do agregado; Geral ok; user2: escopo alheio **403**, Geral mostra só o dele. Limpeza: usuário/cadastro do cenário apagados, sem empresa órfã (conferido), sobras=0, porta 3102 sem listener, log temporário apagado.

## NÃO verificado

- UI consumindo a rota — é a Fase 14.
- Selah servindo `forecast` (pendência acima); treino/avaliação com dados reais de piloto (o banco dev tem 0 desfechos com prazo; a rota assume isso de frente).
- O cron/worker no ambiente da VPS.
