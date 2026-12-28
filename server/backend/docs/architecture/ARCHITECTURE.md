# Arquitetura do backend

Um processo HTTP em Rust, com o trabalho de fila em lambdas e o que é comum em libs.
A anatomia vem do backend do Cadence e está fixada no [ADR 0002](adr/0002-anatomia-cadence.md).

## Desenho

```
cmd/api ──compõe──> services/system ──usa──> libs/domain (portas)
   │                      │                        ▲
   │                      └──rotas (http.rs)       │
   ├──middlewares (request id, CORS, HTTPS, cabeçalhos)
   └──libs/http (envelope, erro, paginação)   libs/config   libs/observability

lambdas/mailer ──usa──> libs/domain (MailTransport)  ← adapter na borda
```

Regras que valem desde o primeiro commit:

- o domínio não conhece axum, sqlx nem SMTP: porta no domínio, adapter na borda;
- `cmd/api` não tem regra de negócio: monta estado, middlewares e routers;
- serviço não importa serviço, nem crate de adaptador;
- um runner de migration na subida, migrations por serviço.

## O que existe

`GET /api/v1/health` e `GET /api/v1/version` no envelope do NestJS
(`{success, timestamp, data}`), 404 com o corpo de erro do contrato
(`{statusCode, error, message, path, timestamp}`), request id, CORS, cabeçalhos de
segurança, timeout, catch-panic, shutdown por SIGTERM e a regra de HTTPS do ADR 0003.

O health responde `db: "not_configured"` enquanto não há banco (fatia 2 da #19), e
`503` quando um probe acusar `down`.

## O que ainda não existe

Banco e migrations, `tasks` e os outros domínios, auth e RBAC, SSE, TLS no próprio
processo, métricas e OpenAPI. Cada um chega com a issue dona; nada de scaffold morto.

## Contrato com o app

O app consome `/api/v1` do NestJS hoje. A migração é incremental: o Rust só entra na
frente quando o teste de contrato comparar as duas APIs campo a campo, no CI (#90, #164).
