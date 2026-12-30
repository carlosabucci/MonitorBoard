# Backend do MonitorBoard

API em Rust + axum, na anatomia do ADR 0002: **um processo HTTP** (`cmd/api`)
que compõe os serviços, **lambdas** para o trabalho de fila e **libs** compartilhadas.

A API de produção continua sendo o NestJS, em [`server/nest-api/`](../nest-api/README.md).
O Rust substitui o Nest quando produzir a mesma resposta, com os mesmos status e as mesmas
mensagens, para as mesmas entradas — medido por teste de contrato (#19, #90, #164).

| Caminho | Responsabilidade |
| --- | --- |
| `cmd/api` | raiz de composição: lê o ambiente, monta estado, middlewares e routers, serve e encerra |
| `services/` | um crate por domínio, dono das próprias rotas (`system` e `tasks` hoje; `auth`… depois) |
| `lambdas/` | um crate por worker (`mailer` hoje) |
| `libs/` | `domain` (tipos e portas, zero I/O), `http` (envelope, erro, paginação), `config`, `observability` |
| `migrations/` | migrations; o bootstrap (`0001_init.sql`) cobre o recorte de tarefas, e cada serviço ganha a sua quando tiver tabela própria |
| `tests/` | e2e e carga, quando existirem fluxo e rota para isso |

## Rodar

```bash
cargo run -p monitorboard-api
# GET http://127.0.0.1:8080/api/v1/health
# GET http://127.0.0.1:8080/api/v1/version
# GET http://127.0.0.1:8080/api/v1/tasks      (só com DATABASE_URL; 401 sem identidade)
# POST/PATCH/DELETE /api/v1/tasks também; ver docs/architecture/api/routes.md

cargo run -p monitorboard-mailer -- lambdas/mailer/events/verify-email.json
```

Com banco:

```bash
docker compose up -d postgres                    # ou qualquer Postgres 16
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/monitorboard
cargo run -p monitorboard-api                    # aplica as migrations e responde db: "up"
psql "$DATABASE_URL" -f scripts/seed-demo.sql    # 3 usuários, 1 projeto, 12 tarefas

# identidade por cabeçalho só existe com a feature, que é como o teste de contrato entra:
cargo run -p monitorboard-api --features contract-test
curl -H 'x-user-id: u-owner' -H 'x-role: owner' 'http://127.0.0.1:8080/api/v1/tasks?limit=5'
```

Sem `DATABASE_URL` o processo sobe e o health responde `db: "not_configured"`.

Variáveis em `.env.example`: `APP_ENV`, `HOST`, `PORT`, `APP_NAME`, `ALLOW_SERVERS`,
`TLS`, `ALLOW_PLAINTEXT`, `MIGRATE`, `RUST_LOG`. `MIGRATE=off` é para banco cujo esquema já foi
aplicado por outro dono (o Prisma, no teste de contrato). Em produção o processo **não sobe** sem `TLS=proxy`
declarado, e request claro atrás do proxy volta 308 (ver `docs/architecture/ARCHITECTURE.md`).

## Gates

```bash
just check        # fmt + clippy + test + structure
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
node scripts/check-structure.mjs
```

Rodam no workflow `Rust` do CI.

## Estado da migração

| item | estado |
| --- | --- |
| esqueleto, health, versão | feito (#19 fatia 1) |
| envelope, erro, paginação, request id | feito |
| HTTPS sempre (falha na subida sem TLS declarado, 308 atrás do proxy) | feito (#317 parcial) |
| banco, migrations, `schema_parity` | feito (#19 fatia 2): pool, runner na subida, bootstrap e paridade no CI. As migrations `0008`–`0016` fecham as tabelas que os serviços já liam e a migration nunca criava |
| `tasks` leitura: listagem, filtro, paginação e recorte por cargo | feito (#19 fatia 3) |
| `tasks` escrita: `POST`, `PATCH`, `DELETE`, validação e atividade | feito (#19 fatia 4) |
| `announcements`: lista, detalhe, publicação, edição e remoção | feito (#317) |
| teto de corpo explícito, com `413` no corpo de erro da API | feito (#838): `BODY_LIMIT`, padrão 1 MB |
| contrato Nest ↔ Rust no CI | feito (#19 fatia 5): job `Contrato (Nest × Rust)` compara as duas no mesmo Postgres |
| auth e RBAC | feito (#20): 15 rotas de sessão, Argon2id (o hash bcrypt antigo é trocado no login), 2FA, sessões por dispositivo; o endurecimento da #502 está no código, a issue segue aberta |
| `users`, `projects`, `calendar`, `finance`, `reports`, `okr`, `feedback`, `notifications`, `invites`, `hr` | feito (#150 a #161) |
| `roles`: lista, permissões do cargo e checagem de permissão | feito (#932): a matriz do domínio, sem tabela |
| `activity`: o feed recente com o autor | feito (#929) |
| `messages`: caixa de entrada, enviadas, envio, broadcast e o estado da linha | feito (#928) |
| `audit`: a trilha paginada e o resumo da semana | feito (#933) |
| `stats`, `team`, `updates` | falta: são os módulos do Nest que ainda não têm crate nem issue própria (o buraco do mapa está na #317) |
| SSE, TLS no processo, métricas | falta (#317) |

Enquanto a coluna da direita tiver item, o NestJS é a API que o app consome.
