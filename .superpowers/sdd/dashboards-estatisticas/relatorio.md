# Fase 14 — Mapa de calor, gráficos e dashboards (v3.29.0)

- Branch `feature/dashboards-estatisticas` → merge `--no-ff` `c52c921` (commit `c432898`).
- Sessão sem Claude/Anthropic (Qwen 3.8 Flash Next), exceção do dono de 2026-11-23.

## O que foi feito

- **Relatórios** — bloco "Fluxo da empresa" (gráfico em CSS puro; **nenhuma lib nova**): tempo em cada coluna (barra p50 + p85), vazão das últimas 8 semanas com a leitura da tendência (regressão da Fase 12), WIP por coluna, taxa de atraso com a conta (`late de withDue`), paradas 7+ dias, retrabalho e tempo de ciclo (mediana/p85/amostra). Cada bloco com **data do cálculo e amostra** ("nenhum número sem origem" — `evaluatedAt` adicionado ao `/metrics/company`); estado vazio específico por bloco (sem mudança de status, sem conclusão em 8 semanas, sem tarefa com prazo).
- **Dashboard + página de Insights** — um único `app-ml-cards` (input `companyId` → recarrega no filtro do Modo Geral):
  - **Gargalo agora**: fila parada / coluna cheia / pessoa concentrada, com evidência numérica e "por quê";
  - **Risco de atraso**: top tarefas com probabilidade e fatores ("prazo curto na criação aumenta · teve retrabalho aumenta");
  - selo do modo: `modelo (bate o baseline)` / `baseline (dados insuficientes p/ modelo)` / `Selah IA`;
  - sem dado, o cartão diz o motivo (com o `detail` do corte) em vez de esconder o cartão.
- **Carga de Trabalho** — coluna **+14d** no heatmap: previsão por pessoa do `/ml/forecast` (esperado fechar com X abertas) em **tom trocado e borda tracejada**, com legenda própria e tooltip explicando o cálculo — "dias futuros em tom distinto do realizado" era o critério explícito do plano; sem previsão, travessão.
- Serviços tipados novos: `MetricsApiService`, `MlApiService`.

## Decisões técnicas

- Sem lib de gráfico: barras são divs com altura em % — menos supply chain, e os números são poucos por bloco.
- Match previsão↔pessoa **por nome** (a previsão vem do agregado por nome, o heatmap por usuário): nomes divergentes mostram travessão em vez de número errado. Registro como limitação honesta.

## Verificado (2026-12-01)

- `tsc` front e `ng build` limpos (o build é o que valida template aqui; `byColumn` é index signature e o template acessa com `['KEY']`).
- jest back 34/34 (metrics+ml) com o `evaluatedAt` novo; `tsc` back limpo.
- E2E leve vivo (porta 3102): `/metrics/company` devolve `evaluatedAt` e os blocos que os Relatórios renderizam; `/ml/forecast` devolve `mode/gargalo/carga` que os cartões consomem; porta limpa no fim.

## NÃO verificado (acumula para a conferência visual)

- Navegador (sem Chromium+sudo): visual dos gráficos e cartões nos dois temas, 360/1280 px, coluna tracejada do +14d, selos dos modos, estados vazios reais. O critério de pronto do plano pedia Chrome real — a conferência fica para a Fase 15/passa do dono.
- Dados semeado-reais nos gráficos (banco dev tem fluxo miúdo: os blocos vão renderizar majoritariamente em estado vazio — também a conferir visualmente).
