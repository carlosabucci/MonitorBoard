# Arquitetura do backend

Um processo HTTP em Rust, com o trabalho de fila em lambdas e o que é comum em libs.
A anatomia vem do backend do Cadence e está fixada no [ADR 0002](adr/0002-anatomia-cadence.md).

## Desenho

```
cmd/api ──compõe──> services/system ──usa──> libs/domain (portas)
   │                      │                        ▲
   │                      └──rotas (http.rs)       │
   ├──middlewares (request id, CORS, HTTPS, cabeçalhos)
   ├──services/tasks ────usa──> libs/domain (TaskRepository)
   └──libs/http (envelope, erro, paginação)   libs/config   libs/observability

libs/storage ──implementa──> TaskRepository e DatabaseProbe (adapter sqlx)

lambdas/mailer ──usa──> libs/domain (MailTransport)  ← adapter na borda
```

Regras que valem desde o primeiro commit:

- o domínio não conhece axum, sqlx nem SMTP: porta no domínio, adapter na borda;
- `cmd/api` não tem regra de negócio: monta estado, middlewares e routers;
- serviço não importa serviço, nem crate de adaptador;
- um runner de migration na subida, migrations por serviço.

## O que existe

`GET /api/v1/health`, `GET /api/v1/version`, `GET /api/v1/tasks` e
`GET /api/v1/tasks/stats` no envelope do NestJS (`{success, timestamp, data}`), 404 com o
corpo de erro do contrato (`{statusCode, error, message, path, timestamp}`), request id, CORS,
cabeçalhos de segurança, timeout, catch-panic, shutdown por SIGTERM e a regra de HTTPS do
ADR 0003.

O health responde `db: "not_configured"` enquanto não há banco, e `503` quando um probe acusar
`down`. Sem `DATABASE_URL` as rotas que leem dados não sobem: não há o que responder.

`POST`, `PATCH` e `DELETE` de `/api/v1/tasks` escrevem com a validação do contrato (sanitização,
defaults, `.strict()`), soft-delete e o registro de atividade da criação; o que o Nest faz de
diferente está em [`docs/contract-divergences.md`](../contract-divergences.md).

`GET /api/v1/tasks` pagina (`page`, `limit` até 100), filtra (`filter=pending|done`) e recorta
por cargo: `owner`, `admin` e `manager` veem tudo, o resto vê só o que criou ou recebeu. A
ordem é a do contrato (`priority desc`, `dueDate asc`, `createdAt desc`). A identidade entra
pelo [ADR 0005](adr/0005-identidade-ate-a-20.md): cabeçalho só na feature `contract-test`, e
`401` no binário de release até a #20.

## O que ainda não existe

Os outros domínios, auth e RBAC, SSE, TLS no próprio processo, métricas e OpenAPI. Cada um chega com a issue dona; nada de scaffold morto.

## Contrato com o app

O teste de contrato (`tests/contract/`) sobe as duas APIs no mesmo Postgres e compara status, corpo
e `meta` campo a campo; o que diverge de propósito está em
[`docs/contract-divergences.md`](../contract-divergences.md).

O app consome `/api/v1` do NestJS hoje. A migração é incremental: o Rust só entra na
frente quando o teste de contrato comparar as duas APIs campo a campo, no CI (#90, #164).
