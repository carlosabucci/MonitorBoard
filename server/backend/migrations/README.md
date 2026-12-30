# migrations

Área das migrations do banco. Uma migration por serviço, dona do próprio esquema:

- `services/<domínio>/migrations/0001_<assunto>.sql` — o esquema que aquele serviço usa;
- um runner só, na subida do processo (`sqlx::migrate!`), aplicando na ordem dos serviços.

O schema Prisma do NestJS (`server/nest-api/prisma/schema.prisma`) é a referência de
paridade: a fatia 2 da #19 gera a primeira migration a partir dele e adiciona o teste
de `schema_parity`, que compara coluna a coluna, enum a enum e índice a índice.

## Backfill (`0008` a `0016`)

Os serviços portados depois da fatia 2 liam tabelas que só o Prisma criava: num banco
migrado só pelo Rust, `GET /calendar/events`, `/finances/*`, `/reports`, `/okr`,
`/feedback`, `/notifications`, `/hr/*` e `/messages` respondiam 500. As migrations
`0008` a `0016` criam essas tabelas a partir do `schema.prisma`, todas idempotentes
(`CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, enum dentro de um `DO` que
engole o `duplicate_object`): num banco onde o Prisma já criou a tabela, elas não falham
e não mexem em nada. A `0016` completa o `Project`, que a `0001` criou recortado em id e
nome. O que ainda falta completar: `User`, comparado hoje só no recorte da `0001`+`0002`.

## O que existe

- `0001_init.sql` — bootstrap do recorte de tarefas: enums `TaskStatus` e `TaskPriority`
  (mesma ordem do Prisma, de que a ordenação `priority desc` depende), `User` e `Project`
  recortados, `Activity` e `Task` com índices e chaves estrangeiras.
- `scripts/seed-demo.sql` — 1 owner, 1 admin, 1 employee, 1 projeto e 12 tarefas.

O runner é único, na subida (`sqlx::migrate!` em `libs/storage`). O teste
`libs/storage/tests/schema_parity.rs` compara o banco migrado com o schema Prisma e roda no
CI com Postgres como serviço; sem `DATABASE_URL` ele se declara pulado.
