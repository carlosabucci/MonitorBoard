# ADR 0014 — S3, SQS e Lambda locais com MiniStack

- **Status**: proposto
- **Data**: 30/12/2026
- **Issues**: #834

## Contexto

O alvo do backend tem três serviços da AWS: S3 para anexo, SQS para trabalho assíncrono e Lambda
para o job de e-mail (`server/backend/lambdas/mailer`). Hoje não há nenhum deles no ambiente de
desenvolvimento: ou a pessoa aponta para uma conta AWS de verdade, ou não roda o caminho.

O emulador precisa caber em container, não pedir conta e não pedir cartão — o ambiente já sobe com
um `docker compose up` (#833), e a decisão de custo do projeto é zero.

## Decisão

O **MiniStack** (`ministackorg/ministack`, MIT), um container na porta 4566 que responde S3, SQS e
Lambda (e outros) com o mesmo contrato da AWS, no perfil `dev` do `server/compose.yml`.

O backend fala com ele por `AWS_ENDPOINT_URL=http://localhost:4566` e credenciais falsas no `.env`
de desenvolvimento. **A variável só existe em desenvolvimento**: em produção ela não é definida e o
SDK usa o endpoint da AWS — não há código de `if ambiente == dev` no cliente, só configuração.

`scripts/aws-local.mjs` (`npm run aws:local`) cria o bucket e a fila de forma idempotente. A função
Lambda ainda não é criada: o `mailer` é um binário local, não um handler de Lambda — o runtime e o
produtor que publica na fila entram com o auth (#20).

## Alternativas consideradas

- **LocalStack**: era o caminho natural, mas o núcleo virou plano pago em 2025. O MiniStack é o
  substituto livre, com o mesmo modelo de porta única e a mesma convenção de endpoint.
- **MinIO + ElasticMQ**: dois containers em vez de um, e nenhum dos dois cobre Lambda — a peça que
  ainda vai ser necessária quando o mailer virar função.
- **`moto` em modo servidor**: só Python, sem Lambda com Docker e sem persistência simples.
- **Conta AWS de verdade em desenvolvimento**: custo e credencial real na máquina de quem só quer
  rodar o projeto. Contra a decisão de custo zero do projeto.

## Consequências

- O ambiente de desenvolvimento ganha um container e a porta 4566; quem não precisa dele usa o
  perfil sem `dev` (só banco e cache) como antes.
- O caminho de S3 e SQS pode ser testado de verdade na máquina, não só em produção.
- O emulador não é a AWS: comportamento de permissão, limite e erro é aproximado. O que depende
  dessas diferenças continua sendo testado na AWS, quando houver release.
- A função Lambda depende de o Docker do host estar acessível (`/var/run/docker.sock`), porque o
  executor roda a função em container.
- Reversível: parar o serviço `ministack` volta ao estado anterior; nada do app depende dele.
