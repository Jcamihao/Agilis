# Fase 5 — Switch de empresa no front (v3.20.0)

- Branch: `feature/empresa-ativa-front` → merge `--no-ff` na `develop` em `249a739` (commit único `74fdc74`).
- Plano: `docs/plan-empresa-ativa-2026-11.md`, Fase 5.

## O que foi feito

- **Estado por usuário (D2):** `core/active-company-storage.ts` guarda `agilis_active_company:<userId>` no `localStorage`. Lido por três consumidores (auth, ActiveCompanyService, interceptor) — funções únicas de leitura/escrita para nunca divergir. **Sem coluna nova no banco** — D2 aceito como localStorage por navegador.
- **`AuthService.currentCompanyId()`** passou a computed: valor salvo (se ainda é empresa do usuário) senão `companies[0]`. As ~24 telas que chamam `this.auth.currentCompanyId()` passam a respeitar o switch **sem edição individual** — desvio de literalidade do plano (que sugeria plugar o serviço em cada tela) com o mesmo efeito; documentado no código.
- **Interceptor `company-header.interceptor.ts`** (registrado após `authInterceptor` no `app.config`): toda chamada manda `X-Company-Id` quando há empresa salva; `/auth/login` nunca envia; sem valor salvo nada é enviado (backend mantém `companies[0]` — compatível com a v3.18.0).
- **`ActiveCompanyService`**: fachada da UI — `list`, `id`, `name`, `isCurrent`, `set(id, {reload})`, `forget(id)`. `general = signal(false)` pronto para a Fase 6 (nunca persiste hoje).
- **Topbar**: chip fixo → dropdown (padrão de fechar por clique-fora/Escape igual ao menu de usuário). Lista as empresas, tique na ativa, **Geral (todas)** listado desabilitado com selo "em breve". Trocar = grava storage + `window.location.reload()` — é assim que "a troca recarrega as telas" (critério de pronto) vale para as 15 telas que leem empresa no `ngOnInit`.
- **Tela Empresas**: badge `Em uso` / `Inativa nesta sessão`; **Usar esta empresa** no menu "..." (para não-ativas). D5: excluir a ativa chama `active.forget()` e o perfil perde a empresa — `currentCompanyId` cai na próxima.
- **Aceitar convite / criar empresa** gravam a nova empresa como ativa (`refreshCompanies`).
- **Sidebar** lê `ActiveCompanyService.name`; **global-search** usa `currentCompanyId()`.

## Verificado

- `tsc -p tsconfig.app.json --noEmit` limpo; `ng build` de produção limpo.
- Classes `ag-badge--primary/--neutral` existem em `styles/main.scss`.
- Backend intocado nesta fase (jest 99 da Fase 4 vale; o interceptor de front conversa com o validador da v3.18.0 já testado E2E).

## NÃO verificado (conferência do dono)

- Visual/comportamento no navegador (sem Chromium+sudo nesta máquina): abrir o dropdown do switch, o tique na ativa, o selo "em breve", troca → recarga com telas na nova empresa, badges na tela Empresas, "Usar esta empresa", e excluir a ativa caindo na próxima.

## Decisões em aberto marcadas

- **D2**: implementado como localStorage por usuário/navegador (recomendação do plano) — bater com o dono.
- Troca recarrega a página inteira (sem SPA-state-refetch) — mais simples e à prova de tela esquecida; se o dono quiser troca sem reload, é retrabalho na Fase 6+.
