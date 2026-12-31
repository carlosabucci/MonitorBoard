/**
 * `@monitorboard/api-client` — o transporte da API, consumido da fonte.
 *
 * A regra do pacote: nada de rota, nada de tela, nada de `localStorage`. Ele
 * recebe a base, um jeito de obter o token e um jeito de renová-lo, e devolve
 * `request`. Quem liga isso ao app é `src/platform/http.ts` (ADR 0009).
 */
export { ApiError, MENSAGENS, classificarErro } from "./erro";
export type { ApiErrorKind } from "./erro";
export { criarCliente, httpConfig } from "./http";
export type { HttpMethod, OpcoesDaRequisicao, OpcoesDoCliente } from "./http";
export { abrirStreamSse, interpretarBloco, BACKOFF_MS } from "./sse";
export type { EventoDoStream, EstadoDoStream, OpcoesDoStream, Stream } from "./sse";
export { caminhoLegivel } from "./validacao";
export type { ProblemaDeContrato, ResultadoDaValidacao, Validador } from "./validacao";
