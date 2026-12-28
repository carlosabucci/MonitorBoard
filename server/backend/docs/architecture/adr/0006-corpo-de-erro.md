# ADR 0006 — O corpo de erro é só a mensagem

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #19 (fatia 5)

## Contexto

Desde a primeira fatia o Rust respondia erro com
`{ statusCode, error, message, path, timestamp }`, que é o que o `shared/filters/all-exceptions.filter.ts`
do NestJS produz. A suposição nunca tinha sido medida contra a API rodando.

O teste de contrato mediu: o `main.ts` registra **dois** filtros `@Catch()`:

```ts
app.useGlobalFilters(new GlobalExceptionsFilter(), new HttpExceptionsFilter());
```

Com dois filtros globais que capturam tudo, o último responde. E o
`shared/filters/http-exception.filter.ts` responde `{ "message": ... }` e nada mais. O corpo rico do
`all-exceptions.filter.ts` não chega ao cliente: é código que nunca roda em produção.

Também foi medido o `POST`: o Nest responde `201`, e o Rust respondia `200`.

## Decisões

1. **`ApiError` responde `{ "message": ... }`**, com a lista de erros por campo quando houver. O tipo
   `ErrorBody` passa a ter um campo só.
2. **A mensagem do `500` genérico é `Internal server error`**, o texto literal do filtro — não
   "Erro interno do servidor", que era do filtro que não roda.
3. **`POST /tasks` responde `201`**, como o Nest.
4. **O teste de contrato compara o corpo de erro inteiro**, não só a mensagem: é o que impede a
   divergência de voltar sem ninguém ver.

## Consequências

- O app desktop não muda: ele lê `message` (`apps/desktop/src/api.ts`), nunca `statusCode`, `error` ou
  `path`.
- O `packages/mocks` do app ainda monta o corpo rico em `falha()`; isso é do lado do app e precisa de
  issue própria, porque os testes de tela rodam contra um corpo que a API não manda.
- O `path` sai do corpo: quem quiser o caminho tem o `x-request-id` e o log do processo.
