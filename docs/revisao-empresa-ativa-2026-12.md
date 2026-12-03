# Revisão final — plano empresa-ativa (2026-11)

Relatório de fechamento das 16 fases do `docs/plan-empresa-ativa-2026-11.md`, executadas entre 2026-11-30 e 2026-12-01. Consolidado; por fase, ver `docs/HANDOFF.md` §9 e `.superpowers/sdd/<branch>/relatorio.md`.

## Números verdes (mediidos em 2026-12-01 pela sessão do agente; dono ainda não conferiu)

| Verificação | Resultado |
|---|---|
| `jest` backend | **155/155** (23 suítes) — rodado no fechamento da Fase 16 |
| `tsc` backend / frontend | limpos |
| `ng build` produção | limpo (1 aviso NG8107 pré-existente no diálogo de importação) |
| E2E leve por fase (F2–F14) | todos com 2 empresas no banco dev, sobras=0, porta limpa após cada rodada |
| Mutantes | 9 mortos ao longo das fases (F12/F13/F7) |
| Varredura de navegador (F15) | 8 rotas × 2 temas + modais + 360 px, **zero erro de console** |
| Graphify | `graphify update .` no fechamento: 3073 nós, 5985 arestas (saída git-ignorada) |

## O que a Fase 15 (navegador) resolveu do "NÃO verificado" das fases anteriores

Com chromium headless rodando nesta máquina (via `playwright-core` + libasound extraída, sem sudo), abriram-se as telas e conferiram-se visualmente nos dois temas: estados vazios e o kanban de 5 colunas (F7/F8/F9), o diálogo de importação aberto (F11), o switch da topbar com dropdown (F5), o filtro/etiqueta do Modo Geral (F6), os cartões de estatística/ML e a coluna tracejada +14d (F13/F14), Relatórios com "Fluxo da empresa" (F14), 360 px (dashboard e Minhas Tarefas), e o menu "..." das Empresas (F4, edição/exclusão visíveis — sem clicar em excluir de verdade). Os defeitos achados nesse processo foram corrigidos na v3.30.0.

## NÃO verificado (o que segue em aberto, atualizado após F15/F16)

- **Arrastar de verdade** (ponteiro real) no Minhas Tarefas, Kanban da equipe e Kanban do projeto — os testes moveram via API/recibo, não via mouse.
- **Importação com .xlsx real do Excel** (fórmulas, datas nativas) — testado com XLSX gerado por exceljs.
- **Produção/VPS** — nada desta sessão foi para a VPS; `master` continua em `c5c9835` (v3.16.x) e o deploy da v3.16.x também nunca teve resultado registrado.
- **Selah servindo `forecast`** (D12) — depende do repo SelahIA + chave nova em `SELAH_APP_KEYS` (só o dono).
- **Mobile real (iOS/Android)** e o widget nativo de data num navegador pt-BR de verdade (o "mm/dd/yyyy" dos prints é locale do chromium de teste; `lang="pt-BR"` está correto).
- Bindings `[class.text-slate-*]` de modais individuais e o hover das Notificações (compilam e o build valida; sem print dedicado).
- **Push**: develop ~46 commits à frente de `origin/develop`; nenhum push nesta sessão (regra do dono).

## Decisões aguardando o dono (batida única sugerida)

- **Batidas em 2026-12-03:** **D18 no backend** — v3.31.0 (`PATCH /move` exige dono/criador/OWNER/ADMIN; vale para os dois kanbans). **D6** — v3.32.0 (migration própria `20261203000000_drop_ai_tables`; tabelas conferidas vazias antes do DROP; o banco da VPS rodará o DROP no deploy).
- **D1–D10, D16**: aplicados como recomendado pelo plano; confirmar. **`VALIDATION` não criado** (IN_REVIEW = Validação) — decisão a chancelar.
- **D7**: aceitar XLS legado exige SheetJS — dependência nova, aprovada?
- **D12**: gerar chave Selah para `forecast` e ativar o modelo remoto.
- Deploy VPS + push da `develop` (commits locais novos desde `9f86da7`: D18 e D6) + apagar branches mergeadas (só com pedido).
- Versionar `.superpowers/`? (contratos/relatórios por fase vivem lá, hoje untracked.)
- Higiene: commit `5d43f1b` tem trailer `Co-Authored-By` residual de texto anterior à ordem de não usar Anthropic (sem amend, por regra).
