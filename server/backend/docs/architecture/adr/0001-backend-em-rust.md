# ADR 0001 — Backend em Rust: caminho e decisões de base

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #19, #317

## Contexto

O `docs/architecture.md` do repositório aponta a API de destino em Rust + axum. A API de
produção hoje é o NestJS. As duas convivem até o Rust passar nos mesmos testes de contrato.

## Decisões

1. **O backend em Rust mora em `server/backend/`.** O repositório já usa `server/` como área
   do backend; repetir "services" no caminho (`services/api`) confundiria com o `services/`
   interno do workspace. O NestJS fica em `server/nest-api/` até a paridade (ADR 0002).
2. **`time` em vez de `chrono`.** Um só tipo de data no domínio; `time` 0.3 formata o ISO-8601
   com milissegundos que o app já parseia e é o que o `sqlx` usa com a feature `time`.
3. **Configuração lida à mão, com erro tipado.** Sem `figment` nem `config`: `Config::from_map`
   lê o ambiente, valida e devolve erro nomeando a variável, e o teste não precisa de processo.
4. **Envelope e erro do NestJS são contrato.** `{success, timestamp, data}` e
   `{statusCode, error, message, path, timestamp}` vêm de `libs/http`, iguais aos do app.
5. **`db: "not_configured"` no health até a fatia 2.** `up` seria mentira sem banco e `down`
   derrubaria um esqueleto que existe para provar que sobe; o `503` já está implementado.

## Consequências

- `server/nest-api/` continua sendo a API que o app consome.
- O CI ganhou o workflow `Rust` (fmt, clippy, test, structure).
