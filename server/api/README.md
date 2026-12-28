# API em Rust

Backend novo do MonitorBoard, em Rust + axum, com a anatomia que o backend do
Cadence usa. Convive com a API NestJS de `server/backend/`: **o NestJS continua
sendo a API de produção** até o Rust passar nos mesmos testes de contrato.

## Anatomia

```
server/api/
├── cmd/api/                 monta o estado, os middlewares e os routers, e serve. Nada além disso.
├── services/<domínio>/src/
│   ├── domain/              regra pura e portas; não conhece axum, sqlx nem SMTP
│   ├── modules/<feature>/   dto/, flow e tests de uma rota ou de um grupo de rotas
│   ├── storage/             adapter do banco (porta no domínio, adapter aqui)
│   ├── middleware/
│   └── migrations/          migration do serviço, um runner só na subida
├── lambdas/<worker>/        consumidor de fila, um por fila (ver `lambdas/README.md`)
├── libs/                    o que os dois compartilham: http, config, observability
└── tests/                   contrato e integração
```

O que existe hoje: `services/system` (health e versão), `lambdas/mailer` e as três
`libs`. O que **não** existe: banco, migrations, auth, os outros domínios, SSE,
TLS. Cada um chega com a issue que o possui (#19 fatias 2 a 5, #20, #150 a #161,
#317), e nada de scaffold morto antes disso.

## Regras

- O domínio não conhece axum, sqlx nem I/O. Porta no domínio, adapter na borda.
- `cmd/api` não tem regra de negócio: monta estado, middlewares e routers.
- Uma migration por serviço, com um runner único na subida (`sqlx::migrate!`).
- Nomenclatura em inglês (CONTRIBUTING); texto de interface continua saindo do app.
- Sem `unwrap`, `expect` ou `panic!` fora de teste e de inicialização: erro é tipo.
- Envelope, erro, paginação e `x-request-id` vêm de `libs/http`; nenhum serviço redefine.
- O processo não conhece provedor de hospedagem: lê `HOST` e `PORT` do ambiente e
  não assume proxy, plataforma ou certificado.

## Rodar

```bash
cd server/api
cargo run -p api
# GET http://127.0.0.1:8080/api/v1/health
# GET http://127.0.0.1:8080/api/v1/version
```

Variáveis (`.env.example`):

| variável | default | o que faz |
| --- | --- | --- |
| `APP_ENV` | `development` | `development`, `test` ou `production`; valor desconhecido não sobe |
| `HOST` | `127.0.0.1` | endereço do listener |
| `PORT` | `8080` | porta do listener |
| `APP_NAME` | `Inserth API` | nome que a API usa em log e e-mail |
| `ALLOW_SERVERS` | vazio | origens CORS; sem scheme, recebe `http` em dev e `https` em produção |
| `TLS` | `disabled` | `disabled` ou `proxy`. Em produção, só `proxy` sobe |
| `ALLOW_PLAINTEXT` | vazio | `1` libera HTTP fora de loopback em desenvolvimento |
| `RUST_LOG` | `info,tower_http=info` | filtro do log |

## HTTPS

Nenhuma conexão em claro, em nenhum salto:

- **produção** não sobe sem `TLS=proxy` declarado; sem isso o processo falha na subida com a mensagem na variável.
- com `TLS=proxy`, request sem `X-Forwarded-Proto: https` volta **308** para `https://<host><caminho>`, e HSTS vai em toda resposta.
- **desenvolvimento** aceita HTTP só em loopback (`127.0.0.1`, `::1`, `localhost`); fora disso exige `ALLOW_PLAINTEXT=1` explícito.
- a terminação TLS dentro do processo (certificado no próprio binário) entra com a #317; o processo não assume provedor, proxy nem certificado.

## Gates

```bash
cargo fmt --all --check
cargo clippy --all-targets --all-features -- -D warnings -W clippy::pedantic
cargo test --all
```

Rodam no workflow `Rust` do CI. O job de banco (`sqlx prepare`, contrato, `schema_parity`)
entra com a fatia 2 da #19 e com a #23.

## Estado da migração

| item | estado |
| --- | --- |
| esqueleto, health, versão | feito (#19 fatia 1) |
| envelope, erro, paginação, request id | feito |
| banco, migrations, `schema_parity` | falta (#19 fatia 2) |
| `tasks` (5 rotas) e autorização | falta (#19 fatias 3 e 4) |
| contrato `Nest` ↔ `Rust` no CI | falta (#19 fatia 5, #90, #164) |
| auth e RBAC | falta (#20) |
| demais domínios | falta (#150 a #161) |
| SSE, TLS, métricas | falta (#317) |

Enquanto a coluna da direita tiver item, o NestJS é a API que o app consome.
