# ADR 0005 — `packages/contracts` como fonte dos tipos da API

- **Status**: aceito (a adoção pelo app ainda está pendente — ver consequências)
- **Data**: 28/12/2026
- **Issues**: #182, #43, #90

## Contexto

Hoje os tipos da API são redefinidos à mão em `apps/desktop/src/api.ts`: `Task`,
`Project`, `User`, `FinanceOverview` e os demais são cópias do que o backend
devolve. O `api.ts` tem mais de mil linhas, e a tipagem dele é frouxa em pontos
conhecidos — a #43 existe justamente para tipar a camada de API e religar
`no-explicit-any`.

Duas cópias do mesmo tipo divergem sem avisar: o backend acrescenta um campo, o
app continua compilando, e a tela nova lê `undefined`.

## Decisão

`packages/contracts` é a fonte dos tipos compartilhados entre app e API. Regra:
**nenhum tipo de resposta de API é redefinido dentro do app**. Campo que muda no
backend muda aqui, e o app para de compilar até acompanhar.

O pacote é consumido da fonte, como o ui-kit (ADR 0004), e não carrega regra de
negócio: só forma de dado.

## Alternativas consideradas

- **Gerar os tipos do OpenAPI do NestJS**: descartado por enquanto. O Swagger do
  backend é fonte boa, mas o gerador vira uma etapa de build e uma dependência de
  ferramenta para um ganho que a #90 (teste de contrato Nest ↔ Rust) já cobre de
  outro jeito: comparar comportamento, não só forma.
- **Deixar a cópia manual**: é o estado atual e é o que produz o bug silencioso.
- **Tipos no backend e importados pelo app**: inverteria a dependência — o app
  passaria a depender do projeto da API para compilar.

## Consequências

- Fica fácil: um lugar para o campo mudar; o compilador aponta os usos.
- Fica difícil: migrar `api.ts` (1.135 linhas) para os tipos do pacote é trabalho
  de fatia, e a #43 é onde ele acontece.
- **Pendência registrada**: o pacote existe e está publicado no repositório, mas
  **ainda não é importado por ninguém** (o `api.ts` continua com os tipos locais).
  Este ADR registra a decisão; a adoção é a #43.
