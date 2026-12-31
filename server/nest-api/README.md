<div align="center">

# Backend do MonitorBoard

**A API que sustenta o [MonitorBoard](../../apps/desktop).**

> API de produção até o backend em Rust ([`server/backend`](../backend/README.md)) ter paridade
> de contrato. A migração e o porquê estão no
> [ADR 0002](../backend/docs/architecture/adr/0002-anatomia-backend.md).

Monólito modular em NestJS: 21 módulos, um contrato HTTP versionado em `/api/v1`, autenticação com JWT + 2FA,
RBAC por cargo e documentação Swagger gerada a partir do código.

<img alt="NestJS" src="https://img.shields.io/badge/NestJS_10-E0234E?logo=nestjs&logoColor=white">
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript_5-3178C6?logo=typescript&logoColor=white">
<img alt="Prisma" src="https://img.shields.io/badge/Prisma_5-2D3748?logo=prisma&logoColor=white">
<img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL_16-4169E1?logo=postgresql&logoColor=white">
<img alt="Redis" src="https://img.shields.io/badge/Redis_7-DC382D?logo=redis&logoColor=white">
<img alt="Docker" src="https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white">
<img alt="Swagger" src="https://img.shields.io/badge/OpenAPI_3-85EA2D?logo=swagger&logoColor=black">

</div>

---

## Sobre

A API é o cérebro do MonitorBoard: guarda o estado de tudo (tarefas, projetos, calendário, financeiro, RH, metas,
mensagens), valida cada entrada e decide quem pode ver o quê. O cliente desktop não tem regra de negócio — ele pede,
a API responde.

Duas escolhas estruturais:

- **Monólito modular, não microsserviços.** Cada domínio é um módulo NestJS com controller, service, DTOs e seu
  próprio acesso a dados. Um deploy só, domínios separados, e a possibilidade de extrair um módulo depois sem
  reescrever o resto.
- **Um contrato versionado.** Tudo vive sob `/api/v1`, documentado no Swagger, com envelope de resposta único
  (`{ data, message }`) e um filtro global que traduz exceções em erros previsíveis.

## Arquitetura

```mermaid
flowchart TB
  Client["MonitorBoard (Tauri)"] -->|HTTPS · /api/v1| Pipe

  subgraph API["server/nest-api · NestJS"]
    direction TB
    Pipe["ValidationPipe · DTOs (class-validator)"]
    Pipe --> Guard["Guards<br/>JWT · 2FA · RBAC · Throttler"]
    Guard --> Modules

    subgraph Modules["21 módulos de domínio"]
      direction LR
      M1["auth · users · invites"]
      M2["tasks · projects · okr · calendar"]
      M3["team · hr · hiring · feedback"]
      M4["finance · reports · stats"]
      M5["messages · notifications · announcements"]
      M6["activity · audit · updates"]
    end

    Modules --> Interceptor["Interceptors<br/>resposta · logging · auditoria"]
  end

  Interceptor --> Prisma[("PostgreSQL · Prisma")]
  Interceptor --> Redis[("Redis · cache")]
  Modules --> Mail["E-mail<br/>SMTP + Resend"]
```

### Ciclo de uma requisição

```mermaid
sequenceDiagram
  participant C as Cliente
  participant V as ValidationPipe
  participant G as Guards
  participant S as Service
  participant P as Prisma
  C->>V: requisição + DTO
  V->>G: payload validado
  G->>S: usuário autorizado (role + escopo)
  S->>P: leitura/escrita
  P-->>S: entidades
  S-->>C: { data } com envelope padrão
  Note over G,C: 401 sem token · 403 sem permissão · 429 acima do limite
```

## Domínios

| Módulo | Rotas | O que faz |
| --- | --- | --- |
| `auth` | `/auth/*` | login, refresh, 2FA (setup, verify, enable, disable), troca e reset de senha, sessões, cadastro com convite |
| `users` | `/users/*` | perfil, preferências, listagem administrativa, exclusão de conta |
| `invites` | `/invites/*` | convites de acesso com expiração, revogação e estatísticas |
| `roles` | `/roles/*` | cargos e o que cada um pode fazer |
| `tasks` | `/tasks/*` | CRUD, filtros, estatísticas e série por dia |
| `projects` | `/projects/*` | projetos, membros, progresso e prazo |
| `okr` | `/okr/*` | objetivos e metas por trimestre |
| `calendar` | `/calendar/events` | eventos e reuniões com participantes e notificação |
| `team` | `/team/*` | diretório, presença e status |
| `hr` | `/hr/*` | pulse surveys, kudos, notas de RH e vagas com etapas de recrutamento |
| `finance` | `/finances/*` | transações, visão geral, folha e saúde financeira |
| `reports` | `/reports/*` | KPIs, tendência, despesas, atividade, NPS e operação |
| `stats` | `/stats` | números do painel inicial |
| `events` | `/events` | feed de eventos do sistema |
| `messages` | `/messages/*` | caixa de entrada interna, envio, broadcast, pastas e busca |
| `notifications` | `/notifications/*` | notificações por evento, leitura individual e em lote |
| `announcements` | `/announcements/*` | comunicados fixados para toda a empresa |
| `activity` | `/activity` | feed de atividade do time |
| `audit` | `/audit` | log de auditoria das ações sensíveis |
| `feedback` | `/feedback/*` | bugs e sugestões, com controle de acesso por usuário |
| `updates` | `/updates/*` | manifesto e pacotes do updater do app desktop |

## Segurança

- **JWT** de acesso curto (15 min por padrão) + refresh token de 7 dias, com rotação e revogação por sessão
- **2FA por TOTP**: segredo, QR code e verificação em duas etapas no login
- **RBAC** por cargo, com guard global e escopo por recurso (o usuário só alcança o que é dele)
- **Rate limiting** por rota e por IP, com limite mais duro nas rotas de autenticação
- **Proteção contra força bruta**: contador de falhas e bloqueio progressivo por conta
- **Helmet** com CSP em produção, HSTS, `noSniff`, `frameguard` e política de referência
- **CORS por allowlist**, incluindo as origens nativas do Tauri
- **Validação de tudo que entra** com `class-validator` + schema de ambiente em Zod (a API não sobe com env inválida)
- **Log de auditoria** e interceptor de logging com request id

## Estrutura

```
server/backend/
├── prisma/
│   └── schema.prisma        # ~20 modelos e enums do domínio
├── src/
│   ├── main.ts              # bootstrap, Helmet, CORS, versionamento, Swagger
│   ├── app.module.ts        # composição dos módulos
│   ├── config/              # validação de ambiente (Zod)
│   ├── modules/             # 21 domínios, cada um com controller/service/dto
│   └── shared/              # guards, interceptors, filters, pipes, mail, utils
├── tests/                   # e2e (auth, RBAC)
└── Dockerfile               # build multi-stage (usado pelo compose da raiz)
```

## Rodando localmente

Com Docker, o ambiente inteiro (banco, cache, migration, seed, API e UI) sobe com
um comando, a partir da raiz do repositório:

```bash
npm run ambiente          # http://localhost:1573 (UI) e :3000/api/v1/health (API)
npm run ambiente -- --infra   # só banco e cache
npm run ambiente -- --derrubar
```

O compose fica em `server/compose.yml`; a raiz do repositório tem lista branca e
não aceita arquivo a mais.

Sem Docker:

```bash
# 1. dependências
npm install

# 2. ambiente
cp .env.example .env        # preencha JWT_SECRET, JWT_REFRESH_SECRET e UPDATER_SECRET

# 3. banco e cache
docker compose up -d postgres redis

# 4. schema e cliente
npm run prisma:generate
npm run prisma:migrate

# 5. API em modo watch (http://localhost:3000/api/v1)
npm run start:dev
```

Swagger em **http://localhost:3000/api/docs**.

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run start:dev` | sobe a API em watch |
| `npm run build` | compila para `dist/` |
| `npm run start:prod` | roda o build |
| `npm run lint` | ESLint com fix |
| `npm test` | testes unitários |
| `npm run test:e2e` | testes de integração |
| `npm run prisma:migrate` | aplica migrations em dev |
| `npm run prisma:migrate:prod` | aplica migrations em produção |
| `npm run prisma:studio` | abre o Prisma Studio |
| `npm run prisma:seed` | popula dados de exemplo (exige `SEED_PASSWORD` no ambiente) |

### Docker

```bash
docker compose up --build      # api + postgres + redis
```

O `Dockerfile` é multi-stage (build com `npm ci`, runtime enxuto, usuário sem privilégio) e roda como
`node dist/src/main.js`.

## Reset de senha (administrativo)

```bash
node node-reset.password.js pessoa@empresa.com "nova-senha"
```

## Autor

**Carlos Abucci** · [GitHub](https://github.com/carlosabucci) · [Portfólio](https://carlos-abucci.vercel.app)
