# Relatório — Fase 15: auditoria de tema claro/escuro (v3.30.0)

## O que foi feito
Auditoria visual real (primeira vez na sessão: chromium headless via `playwright-core`, sem sudo) + varredura estática de cores, e correção de tudo que quebrou.

### Método
- Palco: build de produção do front servido estático + proxy `/api/v1` → backend dev (3102), login real injetado no storage, tema via `agilis-theme`.
- Varredura 1: 8 rotas (dashboard, my-tasks, kanban equipe, projetos, relatórios, carga, empresas, membros) × light/dark @1280, erros de console capturados.
- Varredura 2: modal de importação, switch da topbar aberto, kanban da equipe, carga com previsão +14d, 360 px (dashboard/my-tasks).
- Varredura 3: aprovações, kanban e lista do projeto (os dois temas).
- Estática: grep de classes `text-slate/gray-200|300`, hex literal e `bg-white/black` nos templates.

### Mecanismo de tema (por que os utilitários "já funcionam")
`tailwind.config.js` mapeia slate/gray/primary para `rgb(var(--c-*/--p-*))`; `[data-theme="dark"]` em `main.scss` inverte os papéis. Consequência: `text-slate-300` no escuro **não é** o cinza claro do Tailwind — é `--c-300` = 74/255, papel de *borda*, ilegível sobre superfície 10–19. Foi essa a família do defeito principal.

### Defeitos achados → correções (commit `9edd93b`)
1. **Textos apagados ilegíveis no escuro** — `text-slate-200/300` em 14 templates (estados vazios de Minhas Tarefas e Kanban da Equipe, ícones de vazio em aprovações/profile/projetos/teams/insights, kanban do projeto, lista, comentários, campos customizados). → `300/400`: no escuro bate com o texto terciário (115); no claro só escurece um degrau.
2. **"Vazão semanal" em branco nos Relatórios** com vazão zero — `(m.weeklyDone | json) === '[0,...]'` nunca casava porque o JsonPipe do Angular 17+ indentava o JSON; ia para o ramo das barras com altura 0. → helper `vazaoTotal(m)` no ts.
3. **Carga de Trabalho com hex literais** — `statusConfig` (badges/barras) e `heatColor` (heatmap) usavam `#f8fafc/#64748b/#dbeafe/#f0fdf4...`: no escuro o "0" do heatmap ficava quase branco (grade clareada) e o badge "Disponível" sumia. → papéis `rgb(var(--c-*))` e funções `rgb(var(--f-*) / alfa)`; legenda passou a chamar `heatColor()` (antes duplicava os hex).
4. **Fundos/hover literais** — painel direito do Kanban `bg-[#fafafa]`, hover das Notificações `#F5F5F5`, pílula ativa do Calendário `#ffffff`, filtros de Projetos (`#e2e8f0`, `#64748b`, `#e5e7eb`, `#6b7280`, anel `#fff`). → variáveis de tema (`bg-surface`, `hover:bg-sidebar-hover`, `rgb(var(--c-200/500/surface))`).
5. **Ícone inexistente** — `calendar_export` não está na Material Symbols e renderizava a ligadura crua "CALENDAR_EXPORT" no botão Exportar .ics. → `calendar_month`.
6. **Rótulo velho da F2** — chip do Acesso Rápido no Dashboard dizia "Insights IA"; a página se chama "Insights". → texto corrigido (conferido no texto da página renderizada).

### Verifiquei
- `ng build` de produção limpo (só o aviso NG8107 pré-existente do diálogo de importação).
- Prints antes/depois dos dois temas: minhas-tarefas (estados vazios legíveis no escuro, claros preservados), relatórios (vazão zero mostra "Nenhuma tarefa finalizada…" no escuro), carga (heatmap 0 discreto e badges tintados corretos no escuro), calendário (pílula ativa escura + ícone correto), projetos, dashboard (chip "Insights"), aprovações, kanban da equipe.
- Zero erro de console em todas as páginas varridas.
- `index.html` tem `lang="pt-BR"`.

### NÃO verifiquei / presumi
- Hover real das Notificações e cada binding `[class.text-slate-*]` de modal individual (compilam, build valida, mas sem print dedicado).
- "mm/dd/yyyy" nos inputs de data dos prints: **presumo não ser defeito do repo** — é o locale do chromium headless (en-US) renderizando o widget nativo; `lang="pt-BR"` está correto. Vale bater o olho num celular real.
- Paleta saturada de dados (índigo/âmbar/vermelho em KPIs, gráficos, tags) deixei como está: tons médios saturados funcionam nos dois temas; migrar tudo para `--f-*` é repintura de marca, não defeito.
- Prints vivem em `/tmp/opencode/shots/img/` (sobreviveram? parte foi perdida num wipe do /tmp no meio da fase; os "depois" recriados; os "antes" existem só como texto neste relatório).

## Como fechar
Merge `--no-ff` do branch `fix/tema-claro-escuro` na `develop` (`3964510`), v3.30.0.
