# Divergências entre o NestJS e o Rust

O Rust tem que responder o mesmo que o NestJS para as mesmas entradas. Onde o NestJS faz algo
que parece defeito, o Rust **reproduz** e a divergência fica registrada aqui, com a issue que
conserta os dois lados ao mesmo tempo. Corrigir só no Rust quebra o app antes de o NestJS sair
de produção.

| # | Rota | NestJS hoje | Rust | Motivo / dono |
| --- | --- | --- | --- | --- |
| 1 | `POST`/`PATCH /tasks` | corpo inválido (campo extra, `assigneeIds[]`, `dueDate` inválido) vira `500 "Erro interno do servidor"` | igual: `500` | O `TasksController` não usa o `ZodValidationPipe`: o zod roda dentro do serviço, o `ZodError` não é `HttpException` e cai no filtro genérico. Correção dos dois lados na issue de validação da escrita (#19, fatia 4 → issue própria) |
| 2 | `GET /tasks` | `date` é texto pt-BR gerado no servidor (`"12 de jan."`, `"Sem prazo"`) | igual, em UTC | Texto de interface nascendo na API, contra a regra de i18n do CONTRIBUTING. Sai quando o app passar a formatar |
| 3 | `DELETE /tasks/:id` | soft-delete com fallback: lê o `_dmmf` do Prisma para saber se existe `deletedAt` | soft-delete direto | O schema é conhecido em tempo de compilação; não há o que adivinhar. O contrato só precisa ver a linha sumir da listagem |
| 4 | `PATCH`/`DELETE /tasks/:id` | `findUnique` não filtra `deletedAt`: dá para editar ou remover de novo uma tarefa já removida | igual | Efeito colateral do soft-delete sem filtro. Decidir junto da issue que revisar a escrita |
| 5 | `GET /tasks?page=abc` | `+page` vira `NaN`, que é falsy, então `\|\| 1` devolve a **página 1** com `200` | `400 "page precisa ser um número inteiro"` | Medido no teste de contrato em 28/12/2026: não é `500` como a #19 supunha. Divergência de propósito — erro de cliente é `400` —, e o app não manda isso. A issue de contrato (#90) decide se o Nest acompanha |
| 6 | `POST`/`PATCH /tasks` com JSON quebrado | `400` com a mensagem do body parser do express | `400 "JSON inválido"` | Mesmo status, texto diferente. Só importa se o teste de contrato comparar a mensagem |
| 7 | `POST`/`PATCH /tasks` com campo de tipo errado | `500`, como o item 1 | `500` | Mesmo caso do item 1: mensagem do zod não vira `400` |
| 8 | **todas as rotas** | corpo de erro é `{ "message": ... }` e nada mais | `{statusCode, error, message, path, timestamp}` | O `main.ts` registra **dois** filtros `@Catch()` (`useGlobalFilters(GlobalExceptionsFilter, HttpExceptionsFilter)`) e o último responde só a mensagem. O Rust reproduz o `all-exceptions.filter.ts`, que nunca roda em produção. Medido no teste de contrato em 28/12/2026. Corrigir o Rust para `{message}` muda o corpo de todas as rotas já entregues: fatia própria, com o teste de contrato verde antes e depois |
