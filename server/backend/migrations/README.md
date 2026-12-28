# migrations

Área das migrations do banco. Uma migration por serviço, dona do próprio esquema:

- `services/<domínio>/migrations/0001_<assunto>.sql` — o esquema que aquele serviço usa;
- um runner só, na subida do processo (`sqlx::migrate!`), aplicando na ordem dos serviços.

O schema Prisma do NestJS (`server/nest-api/prisma/schema.prisma`) é a referência de
paridade: a fatia 2 da #19 gera a primeira migration a partir dele e adiciona o teste
de `schema_parity`, que compara coluna a coluna, enum a enum e índice a índice.

Nada aqui é executado hoje: o processo ainda não abre conexão de banco.
