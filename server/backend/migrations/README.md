# migrations

Área das migrations do banco. Uma migration por serviço, dona do próprio esquema:

- `services/<domínio>/migrations/0001_<assunto>.sql` — o esquema que aquele serviço usa;
- um runner só, na subida do processo (`sqlx::migrate!`), aplicando na ordem dos serviços.

O schema Prisma do NestJS (`server/nest-api/prisma/schema.prisma`) é a referência de
paridade: a fatia 2 da #19 gera a primeira migration a partir dele e adiciona o teste
de `schema_parity`, que compara coluna a coluna, enum a enum e índice a índice.

## O que existe

- `0001_init.sql` — bootstrap do recorte de tarefas: enums `TaskStatus` e `TaskPriority`
  (mesma ordem do Prisma, de que a ordenação `priority desc` depende), `User` e `Project`
  recortados, `Activity` e `Task` com índices e chaves estrangeiras.
- `scripts/seed-demo.sql` — 1 owner, 1 admin, 1 employee, 1 projeto e 12 tarefas.

O runner é único, na subida (`sqlx::migrate!` em `libs/storage`). O teste
`libs/storage/tests/schema_parity.rs` compara o banco migrado com o schema Prisma e roda no
CI com Postgres como serviço; sem `DATABASE_URL` ele se declara pulado.
