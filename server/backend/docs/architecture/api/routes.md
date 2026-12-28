# Contrato REST v1

Prefixo `/api/v1`. Envelope de sucesso e corpo de erro iguais aos do NestJS.

| Método | Rota | Resposta |
| --- | --- | --- |
| GET | `/api/v1/health` | `{success, timestamp, data: {status, db, version, commit}}`; `503` com `db: "down"` |
| GET | `/api/v1/version` | `{success, timestamp, data: {version, commit, builtAt}}` |

Erro: `{statusCode, error, message, path, timestamp}`. Rota inexistente responde 404 com
`Cannot <MÉTODO> <caminho>`.

As 118 rotas do NestJS entram por domínio, uma issue cada (#150 a #161), com o contrato
de cada uma em `packages/contracts` (#90).
