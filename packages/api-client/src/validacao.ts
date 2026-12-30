/**
 * A checagem de formato da resposta, sem acoplar o transporte a uma biblioteca.
 *
 * O `api-client` não sabe que existe Zod (nem deve: ele é o transporte, não o
 * contrato). Ele só conhece esta forma mínima — a mesma que o `safeParse` do
 * Zod entrega — e o app decide com o que validar.
 *
 * O caminho do problema é `PropertyKey` e não `string | number` porque é assim
 * que o Zod tipa: aceitar o tipo dele evita uma conversão que só existe para
 * agradar o compilador.
 */
export type ProblemaDeContrato = { caminho: string; mensagem: string };

export type ResultadoDaValidacao<T> =
  | { success: true; data: T }
  | { success: false; error: { issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }> } };

export type Validador<T> = { safeParse(valor: unknown): ResultadoDaValidacao<T> };

/** `["a", 0, "b"]` → `a[0].b`, que é o caminho que a pessoa consegue procurar. */
export function caminhoLegivel(caminho: ReadonlyArray<PropertyKey>): string {
  if (caminho.length === 0) return "(raiz)";
  return caminho
    .map((parte, indice) =>
      typeof parte === "number" ? `[${parte}]` : indice === 0 ? String(parte) : `.${String(parte)}`,
    )
    .join("");
}
