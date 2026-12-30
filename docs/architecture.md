# Arquitetura

Os diagramas deste sistema estão em [`arquitetura/`](arquitetura/README.md), em
C4 e em mermaid: contexto, contêiner, componente e implantação. O texto abaixo
continua sendo a explicação em prosa.

## Hoje

```
MonitorBoard/
├── apps/web/         a UI: React 19 + Vite (TypeScript)
│   ├── src/                   16 telas, App.tsx, App.css e as camadas do ADR 0009
│   └── src/features/          pasta por feature (ADR 0008)
├── apps/desktop/     o casco Tauri 2 (ADR 0010)
│   ├── bundle/                manifesto, tauri.conf.json, ícones, capabilities e o main.rs
│   └── crates/                shell (bandeja, autostart, store, updater) e domain (regra pura)
└── server/nest-api/     NestJS + Prisma + PostgreSQL + Redis (API em producao)
    ├── src/modules/           21 domínios (auth, tasks, projects, finance, hr…)
    ├── src/shared/            guards, interceptors, filters, mail
    └── prisma/                schema, migrations, seed
```

O que dói hoje:

- **Sem fronteira de camada.** `src/` tem três gerações de arquivo na mesma pasta: tela por feature, tela em
  arquivo único (`PageFinances.tsx`, 1.886 linhas) e módulo solto. `App.css` tem 4.568 linhas e 30 temas de cor
  concorrentes; mudar um espaçamento é editar 16 arquivos.
- **Sem fronteira de I/O.** `@tauri-apps/*` é importado em `App.tsx`, `csv.ts` e `hooks/useUpdater.ts`; o
  transporte HTTP mora em `api.ts` junto com tipos e estado de sessão; `@monitorboard/mocks` é importado por
  quatro telas, então dado de demonstração pode entrar em produção.
- **Sem contrato compartilhado.** O app conhece os tipos da API por cópia manual em `src/api.ts`.
- **Um arquivo por tela.** `App.tsx` concentra shell, RBAC, permissões e estado global.
- **Backend em TypeScript** com regra de negócio dividida entre controller e service, sem camada de domínio.

## Alvo

```
MonitorBoard/
├── apps/
│   ├── web/                   a UI: React 19 + Vite, src/{platform,lib,features,components,pages}
│   └── desktop/               o casco Tauri: bundle/ + crates/{shell,domain} (sem src-tauri)
├── packages/
│   ├── ui-kit/                tokens, primitivos, layout, gráficos
│   ├── i18n/                  pt-BR, en, es + tipagem das chaves
│   ├── contracts/             tipos e schemas compartilhados (zod)
│   ├── api-client/            o transporte HTTP, uma porta só
│   ├── mocks/                 dados de demonstração e handlers de MSW
│   ├── config/                tsconfig, eslint, biome, prettier
│   └── a11y/                  movimento reduzido, teclado, anúncio para leitor de tela
├── server/
│   ├── backend/               Rust + axum: cmd/, services/, lambdas/, libs/ (ver abaixo)
│   └── nest-api/              NestJS + Prisma: API de produção até o Rust ter paridade
└── docs/
```

### Frontend

Cinco camadas, uma direção de dependência (ADR 0009):

```
src/platform/    a ÚNICA fronteira de I/O: API nativa (Tauri) e http.ts, a porta da API
src/lib/         puro: sem DOM, sem fetch, sem Tauri
src/features/    a lógica de UI de cada área
src/components/  apresentacional, reutilizável, sem dono de área
src/pages/       a tela fina de cada rota
```

- `packages/ui-kit` é a única fonte de cor, espaçamento, tipografia e primitivo. Nenhum componente de tela
  escreve CSS próprio além de layout. Uma pasta por componente, e os tokens são dado (`tokens/*.json`).
- `packages/i18n` exporta `t()` tipado: chave inexistente quebra o build. Três locales: `pt-BR`, `en`, `es`.
- `packages/contracts` gera os tipos do cliente a partir dos schemas; o app não redefine tipo de API.
- `packages/api-client` é a única porta HTTP; `src/platform/http.ts` liga o cliente ao app (base, token, refresh).
- `packages/mocks` só é importado por `main.tsx` e por teste.
- Telas passam a ser features: `features/tasks/{components,hooks,api.ts}` em vez de `PageTodo.tsx`, e a tela
  fina em `pages/` (ADR 0008).
- Quem confere as regras é `scripts/check-structure.mjs` (`npm run estrutura`), em CI pelo `estrutura.yml`.

O casco segue a anatomia do ADR 0010: `bundle/` só empacota (manifesto, `tauri.conf.json`,
ícones, capabilities) e `crates/shell` guarda `commands/` (entrada fina, que valida), `application/` (casos de uso
e portas) e `adapters/` (store, keyring, http, notificação); `crates/domain` é Rust puro. A UI e o casco são
pastas separadas no mesmo repositório (ADR 0011).

### Backend em Rust

Anatomia do projeto, com o que já está rodando e o que é alvo:

```
server/backend/
├── cmd/api/                   monta o estado, os middlewares e os routers, nada mais
├── services/<domínio>/src/
│   ├── domain/                regra pura e portas (sem axum, sem sqlx)
│   ├── modules/<feature>/     flows, validation, dto/, mappers/, tests/
│   ├── middleware/
│   ├── storage/
│   ├── integrations/
│   ├── policies/
│   └── migrations/
├── lambdas/<worker>/          consumidor de fila, um por fila (ex.: mailer)
├── libs/                      http, config, observability compartilhados
└── tests/                     contrato e integração
```

O backend em Rust mora em `server/backend/` e o NestJS em `server/nest-api/`: a anatomia é a do
backend decidida no ADR 0002 (`cmd/`, `services/`, `lambdas/`, `libs/`). A decisão está no
[ADR 0002](../server/backend/docs/architecture/adr/0002-anatomia-backend.md), com as bases no
[ADR 0001](../server/backend/docs/architecture/adr/0001-backend-em-rust.md).

- Monolito modular com hexágono dentro de cada serviço: domínio não conhece axum, sqlx nem SMTP.
- `sqlx` com migrations versionadas; o schema Prisma vira a referência de paridade.
- Autenticação JWT + RBAC com os mesmos cargos e permissões que o app já usa.
- Contrato `/api/v1` idêntico ao do NestJS, validado por testes de contrato antes de aposentar o serviço antigo.

A migração é incremental: o NestJS continua sendo a API de produção até o Rust passar nos mesmos testes de contrato.
Enquanto isso, os dois convivem no repositório, e o README diz qual é qual.

## Decisões registradas (ADRs)

Cada decisão estrutural tem um ADR em [`docs/adr/`](adr/README.md), com contexto, alternativa descartada e consequência:

- [0001](adr/0001-api-rust-anatomia.md) — anatomia da API em Rust (services, lambdas, libs)
- [0002](adr/0002-monorepo-um-repo.md) — um repositório só
- [0003](adr/0003-app-e-api-gates-separados.md) — gates separados por projeto
- [0004](adr/0004-ui-kit-consumido-da-fonte.md) — ui-kit consumido da fonte
- [0005](adr/0005-contracts-fonte-de-tipos.md) — contracts como fonte dos tipos
- [0006](adr/0006-migracao-incremental-para-rust.md) — migração incremental para Rust
- [0007](adr/0007-politica-de-dependencias.md) — política de dependências
- [0008](adr/0008-estrutura-por-feature.md) — uma pasta por feature, arquivos em inglês kebab-case
- [0009](adr/0009-camadas-do-frontend.md) — camadas do frontend e as doze regras de dependência
- [0010](adr/0010-casco-do-desktop-bundle-e-crates.md) — casco em `bundle/` e `crates/`, sem `src-tauri`
- [0011](adr/0011-app-web-separado-do-casco.md) — a UI em `apps/web`, o casco em `apps/desktop`
