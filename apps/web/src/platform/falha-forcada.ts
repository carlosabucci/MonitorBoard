/**
 * Falha de API forçada, só em desenvolvimento (#169).
 *
 * O estado de erro de cada tela existia no código e **ninguém nunca o viu**:
 * no modo de demonstração quem responde `/api` é o próprio dev server, então a
 * busca nunca falha e o "não deu para carregar / Tentar de novo" nunca aparece.
 * Resultado: pixel que ninguém revisou entrando na fila.
 *
 * Aqui mora a chave que faz a busca falhar **sem** cair no dado de demonstração:
 *
 *   http://localhost:1573/?falha=offline     sem conexão
 *   http://localhost:1573/?falha=timeout     a API demorou demais
 *   http://localhost:1573/?falha=500         servidor com erro
 *   http://localhost:1573/?falha=parse       resposta em formato que o app não conhece
 *
 * Também vale por `localStorage["inserth:falha-forcada"]`, para quem quer a
 * falha em todas as abas sem carregar o parâmetro em cada uma.
 *
 * **Nunca vale em produção**: depende de `DEV` ou do modo de demonstração, e
 * num build de produção os dois são falsos — o Rollup descarta o caminho.
 */

export type TipoDeFalha = "offline" | "timeout" | "http" | "parse";

const CHAVE_LOCAL = "inserth:falha-forcada";

function interpretar(valor: string | null): TipoDeFalha | null {
  if (!valor) return null;
  const normalizado = valor.trim().toLowerCase();
  if (normalizado === "offline") return "offline";
  if (normalizado === "timeout") return "timeout";
  if (normalizado === "parse") return "parse";
  // `500`, `erro`, `http`, `servidor`: todos querem dizer "a API respondeu mal".
  if (normalizado === "500" || normalizado === "http" || normalizado === "erro" || normalizado === "servidor") {
    return "http";
  }
  return null;
}

/**
 * A regra, sem tocar em `import.meta`: recebe o ambiente e o que o navegador
 * tem guardado. É o que os testes exercitam.
 */
export function escolherFalha(ambiente: {
  dev: boolean;
  demonstracao: boolean;
  busca: string;
  armazenado: string | null;
}): TipoDeFalha | null {
  if (!ambiente.dev && !ambiente.demonstracao) return null;
  const daBusca = new URLSearchParams(ambiente.busca).get("falha");
  return interpretar(daBusca) ?? interpretar(ambiente.armazenado);
}

/** A falha ligada nesta sessão, ou `null`. Em produção sempre `null`. */
export function falhaForcada(): TipoDeFalha | null {
  try {
    return escolherFalha({
      dev: import.meta.env.DEV === true,
      demonstracao: import.meta.env.VITE_MOCKS === "1",
      busca: typeof location === "undefined" ? "" : location.search,
      armazenado: typeof localStorage === "undefined" ? null : localStorage.getItem(CHAVE_LOCAL),
    });
  } catch {
    return null;
  }
}

/**
 * Caminhos que **não** entram na falha forçada.
 *
 * Ancorado de propósito: um `\/(auth|health)` solto casaria com
 * `/users/me/authorities` e a tela de permissões ficaria imune sem ninguém
 * entender por quê.
 */
export function caminhoIsento(caminho: string): boolean {
  return /^\/(auth|health)(\/|$)/.test(caminho);
}
