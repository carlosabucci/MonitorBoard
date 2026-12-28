# Arquitetura do MonitorBoard

## Hoje

```
MonitorBoard/
├── apps/desktop/     Tauri 2 + React 19 + Vite (TypeScript)
│   ├── src/                   16 telas em arquivos únicos (App.tsx tem 5.053 linhas)
│   ├── src/hooks/             useUpdater, usePresence
│   └── src-tauri/             core em Rust: bandeja, autostart, store, updater
└── server/nest-api/     NestJS + Prisma + PostgreSQL + Redis (API em producao)
    ├── src/modules/           21 domínios (auth, tasks, projects, finance, hr…)
    ├── src/shared/            guards, interceptors, filters, mail
    └── prisma/                schema, migrations, seed
```

O que dói hoje:

- **Sem camada de componentes.** Cada tela monta o próprio botão, cartão e tabela; `App.css` tem 4.521 linhas e
  30 temas de cor concorrentes. Mudar um espaçamento é editar 16 arquivos.
- **Sem i18n.** Todo texto está em português dentro do JSX.
- **Sem contrato compartilhado.** O app conhece os tipos da API por cópia manual em `src/api.ts`.
- **Um arquivo por tela.** `App.tsx` concentra shell, RBAC, permissões e estado global.
- **Backend em TypeScript** com regra de negócio dividida entre controller e service, sem camada de domínio.

## Alvo

```
MonitorBoard/
├── apps/
│   └── desktop/               Tauri 2: só o invólucro (bandeja, updater, janela)
├── packages/
│   ├── ui-kit/                tokens, primitivos, layout, gráficos
│   ├── i18n/                  pt-BR, en, es + tipagem das chaves
│   ├── contracts/             tipos e schemas compartilhados (zod)
│   ├── config/                tsconfig, eslint, biome, prettier
│   └── web/                   React: telas e features (consome ui-kit, i18n, contracts)
├── server/
│   ├── backend/               Rust + axum: cmd/, services/, lambdas/, libs/ (ver abaixo)
│   └── nest-api/              NestJS + Prisma: API de produção até o Rust ter paridade
└── docs/
```

### Frontend

- `packages/ui-kit` é a única fonte de cor, espaçamento, tipografia e primitivo. Nenhum componente de tela
  escreve CSS próprio além de layout.
- `packages/i18n` exporta `t()` tipado: chave inexistente quebra o build. Três locales: `pt-BR`, `en`, `es`.
- `packages/contracts` gera os tipos do cliente a partir dos schemas; o app não redefine tipo de API.
- Telas passam a ser features: `features/tasks/{components,hooks,api.ts}` em vez de `PageTodo.tsx`.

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
backend do Cadence (`cmd/`, `services/`, `lambdas/`, `libs/`). A decisão está no
[ADR 0002](../server/backend/docs/architecture/adr/0002-anatomia-cadence.md), com as bases no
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
