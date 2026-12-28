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
| 5 | `GET /tasks?page=abc` | `NaN` no `skip`, o Prisma reclama, `500` | `400 "page precisa ser um número inteiro"` | Divergência de propósito: erro de cliente é `400`. O app não manda isso; a issue de contrato (#90) decide se o Nest acompanha |
| 6 | `POST`/`PATCH /tasks` com JSON quebrado | `400` com a mensagem do body parser do express | `400 "JSON inválido"` | Mesmo status, texto diferente. Só importa se o teste de contrato comparar a mensagem |
| 7 | `POST`/`PATCH /tasks` com campo de tipo errado | `500`, como o item 1 | `500` | Mesmo caso do item 1: mensagem do zod não vira `400` |
