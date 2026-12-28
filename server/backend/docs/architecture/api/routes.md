# Contrato REST v1

Prefixo `/api/v1`. Envelope de sucesso e corpo de erro iguais aos do NestJS.

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/health` | `{success, timestamp, data: {status, db, version, commit}}`; `503` com `db: "down"` |
| GET | `/api/v1/version` | `{success, timestamp, data: {version, commit, builtAt}}` |
| GET | `/api/v1/tasks?page&limit&filter` | `{success, timestamp, data: {data: Task[], meta: {total, page, limit, totalPages, hasNext, hasPrev}}}` |
| GET | `/api/v1/tasks/stats` | `{success, timestamp, data: {total, pending, done, urgent}}` |

Erro: `{statusCode, error, message, path, timestamp}`. Rota inexistente responde 404 com
`Cannot <MÉTODO> <caminho>`.

`/api/v1/tasks` e `/api/v1/tasks/stats`:

- `page` (padrão 1) e `limit` (padrão 20, teto 100); `filter=pending` (`todo`, `in_progress`,
  `review`), `filter=done` ou vazio para tudo. `page`/`limit` que não são inteiros respondem `400`
  com a mensagem do parâmetro — o NestJS responde `500` hoje, e a divergência entra em
  `docs/contract-divergences.md` na fatia 5 da #19.
- recorte por cargo: `owner`, `admin` e `manager` veem tudo; os demais veem só onde são
  responsável ou criador. Ordem: `priority desc`, `dueDate asc`, `createdAt desc`.
- `401` sem identidade. Até a #20 a identidade só existe com a feature `contract-test`
  (cabeçalhos `x-user-id` e `x-role`), como decidido no [ADR 0005](../adr/0005-identidade-ate-a-20.md).

As 118 rotas do NestJS entram por domínio, uma issue cada (#150 a #161), com o contrato
de cada uma em `packages/contracts` (#90).
