# tests

Testes que atravessam o processo inteiro:

- `e2e/` — fluxo real contra o binário subindo (login, tarefa, saída), quando o auth existir (#20);
- `load/` — carga e latência por rota (baseline do NestJS antes de qualquer número do Rust, #19 §10);
- `contract/` — teste de contrato: as duas APIs no mesmo Postgres, comparadas campo a campo (#19 fatia 5).
  `seed.sql` prepara o banco sobre o schema do Prisma; `run.mjs` compara. O job `Contrato (Nest × Rust)`
  do CI sobe as duas e roda o script.

Teste de unidade mora junto do código (`src/modules/<feature>/tests`), teste de integração
de um serviço em `services/<domínio>/tests/`.
