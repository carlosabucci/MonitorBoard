<div align="center">

<img src="apps/desktop/public/logo-preto.png" width="76" alt="MonitorBoard" />

# MonitorBoard

**Plataforma de gestão empresarial em um app desktop, com a API que a sustenta no mesmo repositório.**

App em **Tauri 2 + React 19**, API em **NestJS + Prisma**: tarefas, projetos, calendário, equipe, financeiro,
relatórios e comunicação interna de uma empresa pequena, do banco ao botão.

<img alt="Tauri" src="https://img.shields.io/badge/Tauri_2-24C8DB?logo=tauri&logoColor=white">
<img alt="React" src="https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
<img alt="Rust" src="https://img.shields.io/badge/Rust-000000?logo=rust&logoColor=white">
<img alt="NestJS" src="https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white">
<img alt="Prisma" src="https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white">
<img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white">
<img alt="Redis" src="https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white">
<img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white">

<img src="apps/desktop/docs/screenshots/overview.jpg" width="900" alt="Visão geral do MonitorBoard — design alvo (mockup), ainda não é o app" />

<p><sub><b>Print:</b> Visão geral — <b>design alvo</b> (mockup aprovado), não o app de hoje.</sub></p>

</div>

> **As telas acima são o design alvo, não o app de hoje.** Os prints mostram como o MonitorBoard vai ficar depois da reformulação visual (PR #33 e as issues do milestone): faixa escura de title bar, menu `⋯` para as ações secundárias, tipografia e cartões medidos no print de referência. O app que roda hoje é o Tauri + React com a API NestJS, com as telas no visual anterior — o que já existe de verdade é a estrutura, a API, os testes e os dados de demonstração.

Os mockups que servem de medida estão em [`docs/design/`](docs/design/) (HTML, CSS e os prints de comparação), em vez de duplicados aqui. Cada print deste README leva a legenda dizendo se é **app** ou **design alvo**, e a legenda muda no mesmo PR que entrega a tela (#58–#73).

## Sobre

O MonitorBoard começou como um quadro de tarefas e cresceu para ser o sistema operacional de uma empresa pequena:
cada área tem seu módulo, todo mundo entra pelo mesmo app, e o que acontece no dia a dia (tarefa concluída, despesa
lançada, pessoa contratada, meta batida) vira dado no painel.

Duas decisões guiaram o projeto:

- **Desktop primeiro.** É um app que fica aberto o dia inteiro, com ícone na bandeja, início automático e atualização
  silenciosa. Tauri entrega isso com um binário leve, em vez de um Electron de 150 MB.
- **Cliente e API separados por contrato.** Tudo passa por `/api/v1`, documentado no Swagger. O app não guarda regra
  de negócio: ele pede, a API valida, autoriza e persiste.

### Também é um projeto de aprendizado

Este repositório é, além de um produto, o lugar onde eu aprendo na prática: arquitetura em módulos, Rust no core do
app, autenticação com 2FA, RBAC, filas de e-mail, migrations, Docker e o ciclo inteiro de release com atualização
automática assinada. Por isso o histórico é real — inclusive os commits em que eu errei e refiz.

## Estrutura

```
MonitorBoard/
├── apps/
│   └── desktop/             # app desktop (Tauri 2 + React 19 + Vite)
│       ├── src/             # 16 telas, cliente da API, permissões, auto-sync
│       ├── src-tauri/       # core em Rust: bandeja, autostart, store, updater
│       └── docs/screenshots/  # prints usados nos READMEs
├── server/
│   ├── backend/             # API em Rust + axum: cmd/, services/, lambdas/, libs/
│   │   ├── cmd/api/         # raiz de composição do processo
│   │   ├── services/        # um crate por domínio (system hoje)
│   │   ├── lambdas/         # workers de fila (mailer hoje)
│   │   └── libs/            # domain, http, config, observability
│   └── nest-api/            # API NestJS, em produção até o Rust ter paridade
│   └── api/                 # API em Rust + axum, em migração: cmd/, services/, lambdas/, libs/
├── packages/
│   ├── config/              # tsconfig base compartilhado
│   ├── contracts/           # tipos de contrato da API, um só lugar
│   └── ui-kit/              # tokens e primitivos do design aprovado
├── docs/                    # arquitetura, design system e ADRs
└── .github/                 # CI, CodeQL, SonarCloud, templates, SECURITY
```

A raiz não guarda código de produto: só o necessário para rodar tudo de um lugar.

| Comando | O que faz |
| --- | --- |
| `npm run install:all` | instala as dependências do app e da API |
| `npm run lint` | lint no app e na API |
| `npm run build` | build do app (tsc + vite) e da API (nest) |
| `npm test` | testes da API |
| `npm run dev:app` / `npm run dev:api` | app e API em modo desenvolvimento |
| `npm run tauri` | app no shell do Tauri |

Cada pasta tem o seu próprio README com o detalhe de arquitetura, scripts e decisões:

- [`apps/desktop/README.md`](apps/desktop/README.md)
- [`server/backend/README.md`](server/backend/README.md) — API em Rust
- [`server/nest-api/README.md`](server/nest-api/README.md) — API NestJS, em produção até a paridade
- [`server/api/README.md`](server/api/README.md)

Cada pasta tem o seu próprio README com o detalhe de arquitetura, scripts e decisões:

- [`apps/desktop/README.md`](apps/desktop/README.md)
- [`server/backend/README.md`](server/backend/README.md) — API em Rust
- [`server/nest-api/README.md`](server/nest-api/README.md) — API NestJS, em produção até a paridade
- [`server/api/README.md`](server/api/README.md)

## Como rodar

```bash
# 1. API NestJS (a que o app consome hoje) — banco, cache e schema
cd server/nest-api
npm install
cp .env.example .env          # preencha JWT_SECRET, JWT_REFRESH_SECRET e UPDATER_SECRET
docker compose up -d postgres redis
npm run prisma:generate && npm run prisma:migrate
npm run start:dev             # http://localhost:3000/api/v1 · Swagger em /api/docs

# 2. App — em outra janela
cd apps/desktop
npm install
npm run dev                   # http://localhost:1573
# ou
npm run tauri dev             # janela nativa com hot reload
```

## Stack

| Camada | Escolha |
| --- | --- |
| Shell desktop | Tauri 2 (bandeja, autostart, updater assinado) |
| Interface | React 19 + TypeScript + Vite 7 |
| Core | Rust |
| API | NestJS 10 (21 módulos) + Prisma 5 |
| Dados | PostgreSQL 16 + Redis 7 |
| Infra | Docker multi-stage + docker compose |

## Segurança

- JWT de acesso curto + refresh rotativo, renovado de forma transparente no cliente
- 2FA por TOTP com QR code
- RBAC por cargo (21 perfis), aplicado na API e refletido na interface
- Rate limiting, proteção contra força bruta, Helmet e CORS por allowlist (incluindo as origens nativas do Tauri)
- Validação de payload e de ambiente (a API não sobe com configuração inválida)
- Log de auditoria e sessões revogáveis
- Nenhum segredo no repositório: `.env.example` no lugar do `.env`, token do updater e senha do seed vêm do ambiente

## Qualidade e fluxo

- [`CONTRIBUTING.md`](CONTRIBUTING.md) — issue, branch, PR, gates e merge
- [`docs/architecture.md`](docs/architecture.md) — como está hoje e para onde vai
- [`docs/design/design-system.md`](docs/design/design-system.md) — tokens, componentes e regras visuais
- `.github/` — templates de issue (bug, funcionalidade, refatoração, design, tradução), template de PR e Dependabot
- `.github/workflows/ci.yml` — build, tipos e testes do app e da API a cada push e PR

O desenho das telas está em [`docs/design/screenshots/`](docs/design/screenshots), com os mockups HTML em
[`docs/design/mockups/`](docs/design/mockups).

## Autor

**Carlos Abucci** · [GitHub](https://github.com/carlosabucci) · [Portfólio](https://carlos-abucci.vercel.app)

## Licença

MIT. Use, modifique e distribua, mantendo o aviso de copyright. Veja [LICENSE](LICENSE).

