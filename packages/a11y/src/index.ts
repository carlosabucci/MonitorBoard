/**
 * Utilidades de acessibilidade do MonitorBoard.
 *
 * Ficam em `packages/` porque valem para o app inteiro e para o ui-kit: um
 * primitivo que anima consulta `useReducedMotion`, uma lista que navega com
 * seta usa `useRovingTabIndex`, e o que acontece fora da tela é falado por
 * `anunciar`. Nada aqui conhece tela nem API.
 */
export { useReducedMotion } from "./useReducedMotion";
export { useRovingTabIndex } from "./useRovingTabIndex";
export type { OpcoesRoving, RovingTabIndex } from "./useRovingTabIndex";
export { anunciar } from "./anunciar";
