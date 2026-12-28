/**
 * Pacote de mocks do MonitorBoard.
 *
 * Fica em `packages/` porque serve a três consumidores: o app (dev com
 * `VITE_MOCKS=1`), os testes de tela e o catálogo do ui-kit. Nada aqui conhece
 * React nem tela — é resposta de API.
 */
export { API, handlers, resetarMocks } from "./handlers";
export * from "./fixtures";
export { ok, falha } from "./envelope";
