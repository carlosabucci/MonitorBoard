# ADR 0001 — Anatomia da API em Rust: services, lambdas e libs

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #317 (épica), #19 (esqueleto), #23 (CI de Rust)

## Contexto

O `docs/architecture.md` já aponta a API de destino em Rust + axum, com a anatomia
do backend de referência, e a #317 detalha dependências, SSE e TLS. Em 28/12 o dono
pediu explicitamente a divisão: separar o backend em `lambdas` e `services`, como no
backend de referência, e adiantar o trabalho.

> A fala original trazia o nome do projeto de referência; ficou parafraseada aqui, sem
> mudar o pedido.

O repositório hoje tem uma API só, NestJS, em `server/backend/`, e é ela que o app
consome. A migração é incremental: as duas convivem até o Rust passar nos mesmos
testes de contrato.

## Decisões

### 1. A API em Rust mora em `server/api/`, não em `services/api/`

A #317 e a #19 desenham a árvore dentro de `services/api/`. O repositório, porém,
já usa `server/` como a área do backend (`server/backend`), e a anatomia interna é
a da referência (que também vive em `server/backend`, com `cmd/`, `services/`,
`lambdas/` e `libs/` na raiz do workspace Cargo). Duas pastas chamadas `services`
(`server/api/services/<domínio>` e `services/api`) confundiriam mais do que
ajudariam.

Então: **workspace Cargo em `server/api/`**, e dentro dele `cmd/`, `services/`,
`lambdas/`, `libs/`. As issues citam `services/api/` e ficam com essa nota; o
`docs/architecture.md` foi atualizado.

### 2. `time` em vez de `chrono`

Um só tipo de data no domínio. `time` 0.3.55 formata o ISO-8601 com milissegundos
que o app já parseia (`2026-12-28T16:52:00.123Z`), e é o que o `sqlx` usa com a
feature `time` na fatia 2.

### 3. Configuração lida à mão, com erro tipado

Sem `figment` nem `config`: `Config::from_map` lê o ambiente, valida e devolve
`ConfigError` nomeando a variável. Menos uma dependência, e o teste da config não
precisa de processo nem de arquivo.

### 4. `lambdas/` existe desde o primeiro commit

A divisão pedida é services (HTTP) e lambdas (fila). O primeiro worker é o
`lambda-mailer`: recebe um job de e-mail (verificação, redefinição de senha,
convite), renderiza a mensagem que a API manda hoje e entrega por uma porta
(`MailTransport`). O adapter SMTP e o produtor que publica na fila chegam com o
auth (#20); até lá o worker tem teste próprio e roda com o transporte de log.

### 5. `db: "not_configured"` no health até a fatia 2

O contrato da #19 §9 quer `db: "up"` ou `"down"`. Sem banco ligado, dizer `up`
seria mentira e `down` derrubaria o health de um esqueleto que só existe para
provar que sobe. O estado é explícito (`not_configured`), o `Health` já reage a
`Down` com 503, e a fatia 2 troca o probe `NoDatabase` pelo do `sqlx`.

### 6. HTTPS sempre, e falha na subida em vez de servir claro

Produção só sobe com `TLS=proxy` declarado; request claro atrás do proxy volta 308 e HSTS
vai em toda resposta. Desenvolvimento aceita HTTP apenas em loopback, e fora dele exige
`ALLOW_PLAINTEXT=1` explícito. A terminação TLS dentro do processo (certificado no binário)
fica com a #317, que também desenha SSE e métricas. O processo não conhece provedor: não
assume proxy, plataforma nem certificado, e é por isso que a regra é declarativa.

## Consequências

- O app continua no NestJS; nada em `server/backend/` foi alterado.
- O CI ganhou um job `rust` (fmt, clippy pedantic, test). O job com Postgres,
  `sqlx prepare` e contrato entra com a #23 e a fatia 2.
- Quem portar um domínio segue a mesma forma: `domain/` puro, `modules/<feature>`
  com `dto/`, `flow` e `tests`, `storage/` como adapter, rota montada em `routes`.
