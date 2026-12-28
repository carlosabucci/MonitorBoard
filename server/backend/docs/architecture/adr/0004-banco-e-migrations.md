# ADR 0004 — Banco, migrations e paridade de esquema

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #19 (fatia 2)

## Contexto

O `NestJS` usa Prisma sobre Postgres 16, com 21 modelos no `schema.prisma`. O Rust precisa do
mesmo banco, sem ORM e sem inventar esquema: a referência de paridade é o schema Prisma.

## Decisões

1. **`sqlx` com SQL explícito**, sem ORM: query previsível e migration versionada, com o Prisma
   como referência de forma.
2. **Um runner único na subida** (`sqlx::migrate!` em `libs/storage`). Uma migration por serviço
   quando o serviço tiver tabela própria; hoje o bootstrap é único porque só o recorte de
   tarefas existe.
3. **`libs/storage` é o único lugar que conhece `sqlx`**: pool, runner e o probe que o health lê.
   O domínio continua sem I/O.
4. **Sem `DATABASE_URL` o processo sobe** e o health responde `not_configured`; com ela, conecta,
   migra e responde `up` (ou falha na subida se o banco não responder).
5. **Paridade verificada por teste**: `schema_parity` compara enums (com a ordem), colunas, tipos,
   nulidade e índices contra o que o Prisma declara, no CI com Postgres como serviço. Sem
   `DATABASE_URL` o teste se declara pulado em vez de fingir que passou.
6. **Sem macros de query por enquanto**: `query`/`query_as` em runtime evitam exigir banco no build
   e o `.sqlx` versionado; quando o volume justificar, entra com `cargo sqlx prepare`.

## Consequências

- O app continua no `NestJS`; as duas APIs apontam para o mesmo Postgres quando o Rust entrar.
- Modelo novo no Prisma exige migration correspondente aqui, senão o teste de paridade falha.
