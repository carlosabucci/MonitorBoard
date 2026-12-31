/**
 * A ligação entre o app e o transporte da API — a única porta de saída.
 *
 * Aqui mora o que o pacote `@monitorboard/api-client` não pode saber: qual é a
 * base da API neste ambiente, onde o token está guardado e como renová-lo. O
 * resto (prazo, repetição, envelope, `ApiError`) é do pacote.
 */
import { ApiError, classificarErro, criarCliente, httpConfig } from "@monitorboard/api-client";
import { TokenStore } from "./token-store";
import { caminhoIsento, falhaForcada } from "./falha-forcada";

// Detecta ambiente via import.meta.env.DEV (injetado pelo Vite automaticamente)
// No modo de demonstração (`npm run dev:mock`) quem responde é o próprio dev
// server: o plugin `apiDeDemonstracao` do vite.config serve `/api/v1` com os
// dados de `packages/mocks`. Em dev normal, a API local do Nest.
/** Modo demonstração: quem responde `/api/v1` é o dev server, com os dados de `packages/mocks`. */
export const MODO_DEMONSTRACAO = import.meta.env.VITE_MOCKS === "1";

export const BASE_URL =
  import.meta.env.VITE_MOCKS === "1"
    ? "/api/v1"
    : import.meta.env.DEV
      ? "http://localhost:3000/api/v1"
      : "https://monitorboard-api.onrender.com/api/v1";

/** Renova o access token pelo refresh token guardado. Uma renovação por vez, na fila do cliente. */
export async function renovarToken(): Promise<string> {
  const refreshToken = TokenStore.getRefresh();
  if (!refreshToken) throw new Error("Sem refresh token");
  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    TokenStore.clearTokens();
    throw new Error("Sessão expirada");
  }
  // A API embrulha toda resposta em `{ success, timestamp, data }` (o
  // TransformInterceptor é global), então o token está em `data`. Lendo
  // `json.accessToken` o valor vinha `undefined` e a sessão renovada ficava com
  // "Bearer undefined" na chamada seguinte.
  const json = await res.json();
  const data = json?.data ?? json;
  const novo = data?.accessToken;
  if (!novo) {
    TokenStore.clearTokens();
    throw new Error("Sessão expirada");
  }
  TokenStore.setAccess(novo);
  return novo;
}

const cliente = criarCliente({
  baseUrl: BASE_URL,
  obterToken: () => TokenStore.getAccess(),
  renovarToken,
});

/** A mesma função de antes, agora com a base e o token resolvidos aqui. */
const requestDeVerdade = cliente.request;

/**
 * A porta de saída do app, com uma exceção que só existe em desenvolvimento
 * (#169): com `?falha=offline|timeout|500|parse` ligada, a chamada falha
 * **antes** de sair — e por isso não cai no dado de demonstração, que é quem
 * responderia. É o único jeito de ver na tela o estado de erro que cada tela
 * tem escrito e que nunca era renderizado.
 *
 * Em produção `falhaForcada()` devolve `null` sempre, então este `if` não muda
 * nada no app instalado.
 */
export const request: typeof cliente.request = (async (...args: Parameters<typeof cliente.request>) => {
  const falha = falhaForcada();
  if (falha) {
    const [metodo, caminho] = args;
    // Login e health não entram: sem eles o app nem chega na tela que se quer ver.
    const isento = caminhoIsento(String(caminho));
    if (!isento) {
      if (falha === "offline") throw new ApiError(0, "Sem conexão com a internet.", undefined, "offline");
      if (falha === "timeout") throw new ApiError(0, "A API demorou demais para responder.", undefined, "timeout");
      if (falha === "parse") throw new ApiError(0, "Resposta inesperada do servidor.", undefined, "parse");
      throw new ApiError(503, "Servidor indisponível (falha forçada em desenvolvimento).", undefined, "http");
    }
    void metodo;
  }
  return requestDeVerdade(...args);
}) as typeof cliente.request;

export { ApiError, classificarErro, httpConfig, TokenStore };
export type { ApiErrorKind } from "@monitorboard/api-client";
