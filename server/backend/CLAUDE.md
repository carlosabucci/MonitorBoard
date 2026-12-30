# CLAUDE.md — backend do MonitorBoard

Backend em Rust (axum), na anatomia do backend de referência: um processo HTTP que compõe
serviços, lambdas para o trabalho de fila e bibliotecas compartilhadas. Estágio de
esqueleto: layout, contrato e checagens são reais; a API de produção ainda é o NestJS em
`server/nest-api/`, que sai quando o Rust tiver paridade de contrato (#19, #90, #164).

## Comandos

- `just check` — fmt + clippy + test + structure (é o que o CI roda)
- `cargo run -p monitorboard-api` — sobe a API em `127.0.0.1:8080`
- `cargo run -p monitorboard-mailer -- lambdas/mailer/events/verify-email.json` — roda o worker de e-mail local
- `node scripts/check-structure.mjs` — lint de arquitetura, sem toolchain

## Layout e regras de dependência

```
cmd/api/         o único processo: raiz de composição (bin monitorboard-api)
services/        um crate por domínio, dono das próprias rotas
lambdas/         um crate por worker, com binário próprio
libs/            domain (núcleo hexagonal), http, config, observability
```

1. `libs/domain/` nunca faz I/O nem conhece framework (axum, sqlx, reqwest, tokio).
2. Lambda e adaptador nunca veem axum.
3. Serviço não importa outro serviço nem crate de adaptador: fala com portas do domínio.
4. Anatomia fixa: serviço é `Cargo.toml` + `src/{lib,http,service,dto}.rs` + `src/modules/<feature>/`;
   lambda é `Cargo.toml` + `src/{main,handler,event,service}.rs` + `events/`; lib é `Cargo.toml` + `src/lib.rs`.
5. Diretório ou arquivo novo no topo é decisão de arquitetura: precisa de ADR e deste arquivo no mesmo PR.

## Convenções

- Commits: gitmoji + Conventional Commits em português, autor `carlosabucci` (noreply), pequenos.
- Branch + PR sempre; merge com os gates verdes.
- Decisão de arquitetura vira ADR em PT-BR em `docs/architecture/adr/`.
- Código, identificadores e nomes de arquivo em inglês; ADR e conversa com o usuário em PT-BR.
- Segredo não entra no repositório: `.env.example` com a chave vazia.
- Sem scaffold morto: nada de rota, módulo ou crate para o que ainda não existe.

## Nunca

- Fazer I/O ou usar framework dentro de `libs/domain/`.
- Importar serviço de dentro de serviço, ou adaptador de dentro de serviço.
- Criar arquivo fora do layout declarado "temporariamente": o lint quebra o CI.
- Ler, imprimir ou commitar `.env`, chave privada ou token.
- Apagar o NestJS antes da paridade verificada.

## Docs

- `docs/architecture/ARCHITECTURE.md` — o desenho e o que ainda não existe
- `docs/architecture/adr/` — cada decisão, com o motivo
- `docs/architecture/api/routes.md` — o contrato REST
- `README.md` — como rodar e o estado da migração
