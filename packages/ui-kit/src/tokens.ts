/**
 * Tokens de movimento do MonitorBoard.
 *
 * Regra: nenhum componente escreve duração ou curva solta. Se precisa de um
 * tempo novo, ele nasce aqui com nome e motivo.
 *
 * As durações seguem a escala do design aprovado: 120ms para resposta imediata
 * (hover, foco), 180ms para entrada de superfície (menu, tooltip), 240ms para
 * mudança de estado que o olho acompanha (modal, sidebar) e 320ms para o que
 * ocupa a tela toda.
 */

export const duration = {
  /** resposta imediata ao ponteiro: hover, foco, press */
  instant: 120,
  /** entrada de superfície pequena: menu, tooltip, toast */
  quick: 180,
  /** mudança de estado que o olho acompanha: modal, sidebar, transição de tela */
  base: 240,
  /** o que ocupa a tela: abertura de detalhe, troca de rota */
  slow: 320,
} as const;

export const easing = {
  /** sai rápido, chega devagar: entrada de elemento */
  out: "cubic-bezier(0.22, 1, 0.36, 1)",
  /** entra e sai simétrico: movimento entre dois estados */
  inOut: "cubic-bezier(0.65, 0, 0.35, 1)",
  /** acelera no fim: saída de elemento */
  in: "cubic-bezier(0.55, 0, 1, 0.45)",
  /** mola sem overshoot, para transform */
  spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

/** Mola real, para quando CSS não dá conta (contador, gráfico, arrastar). */
export const spring = {
  stiffness: 320,
  damping: 30,
  mass: 1,
} as const;

export const motion = { duration, easing, spring } as const;

export type DurationToken = keyof typeof duration;
export type EasingToken = keyof typeof easing;

/** `transition` pronto para usar em style ou CSS-in-JS. */
export function transition(
  properties: string | string[] = "transform",
  dur: DurationToken = "base",
  ease: EasingToken = "out",
): string {
  const lista = Array.isArray(properties) ? properties : [properties];
  return lista.map((p) => `${p} ${duration[dur]}ms ${easing[ease]}`).join(", ");
}
