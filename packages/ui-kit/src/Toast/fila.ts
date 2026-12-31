/**
 * A poda da fila de avisos.
 *
 * Mora fora do componente porque é regra pura: dada a fila e o teto, quem sai.
 * O que aparece na tela é só a ponta da fila (`slice(-LIMITE)`), então um teste
 * de tela não enxerga a fila crescendo — e era exatamente isso que deixava o
 * excedente acumular sem ninguém notar.
 */
export type ItemDaFila = { id: number; tone?: "info" | "success" | "danger" };

/**
 * Corta a fila no teto, do mais antigo para o mais novo.
 *
 * `danger` não sai por aqui: erro que some sem ser lido volta. Se só houver
 * `danger` sobrando, a fila passa do teto — é o preço de não perder erro.
 */
export function podarFila<T extends ItemDaFila>(fila: T[], teto: number): T[] {
  if (fila.length <= teto) return fila;

  let sobra = fila.length - teto;
  const descartar = new Set<number>();
  for (const item of fila) {
    if (sobra === 0) break;
    if ((item.tone ?? "info") === "danger") continue;
    descartar.add(item.id);
    sobra--;
  }
  return sobra === 0 ? fila.filter((item) => !descartar.has(item.id)) : fila;
}
