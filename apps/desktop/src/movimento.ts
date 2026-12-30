/**
 * A cascata de entrada das listas.
 *
 * O passo e o teto ficam aqui, num lugar só, porque a cascata aparece em duas
 * linguagens: o atraso por item é JS (nas listas que a tela renderiza) e
 * `nth-child` no CSS (nas linhas de tabela, que a tela não controla uma a uma).
 * Com o número em dois lugares, um teste que só repete o número não prova
 * nada — por isso os testes comparam o que está no CSS com o que sai daqui.
 */

/**
 * Movimento reduzido: a convenção das folhas do app.
 *
 * A regra global do kit (`.mb-ui *` em `base.css`) só alcança o que está dentro
 * de `.mb-ui`, e as telas não estão — por isso cada folha do app traz o próprio
 * bloco. O valor é sempre `animation-duration: 0.01ms !important` (com
 * `animation-delay: 0s !important`) e `transition-duration: 0.01ms !important`,
 * que é o que `movimento-app.test.ts` exige. Antes das #147–#149 havia três
 * convenções diferentes nas folhas; esta é a única.
 */

/** Milissegundos entre um item e o seguinte. */
export const PASSO_DA_CASCATA = 40;

/** Quantos itens entram em cascata; do sexto em diante todos entram juntos. */
export const TETO_DA_CASCATA = 5;

/** Atraso de entrada do item `indice`, já com o teto aplicado. */
export function atrasoDaCascata(indice: number): number {
  return Math.min(indice, TETO_DA_CASCATA) * PASSO_DA_CASCATA;
}
