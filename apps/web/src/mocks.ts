/**
 * O modo de demonstração do dev server, em um lugar só.
 *
 * `import.meta.env.VITE_MOCKS` é **string**: `VITE_MOCKS=0` também é verdadeiro,
 * e `Boolean(import.meta.env.VITE_MOCKS)` transformava "0" em demonstração
 * ligada. Aqui a resposta é a comparação com "1".
 *
 * É função, não constante, por dois motivos: a comparação acontece na hora da
 * chamada (o teste pode trocar o valor com `vi.stubEnv`) e o valor não fica
 * congelado no import.
 */
export function mocksAtivos(): boolean {
  return import.meta.env.VITE_MOCKS === "1";
}
