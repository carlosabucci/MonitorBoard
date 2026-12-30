/**
 * O que todo cenário do k6 precisa saber: onde está a API, com quem entrar e
 * como montar o cabeçalho (#832).
 *
 * O login acontece **uma vez**, no `setup()`, e o token vai por cabeçalho. Não é
 * economia: `POST /auth/login` tem limite de 10 tentativas por 15 minutos por IP
 * (`auth.controller.ts`), então login dentro da VU mediria o limitador, não a API.
 */

import { fail } from "k6";
import http from "k6/http";

export const BASE_URL = (__ENV.BASE_URL ?? "http://localhost:3000").replace(/\/+$/u, "");
export const EMAIL = __ENV.PERF_EMAIL ?? "rafael@inserth.com";
export const SENHA = __ENV.PERF_PASSWORD ?? "senha-de-demonstracao";

/** Cabeçalho padrão: JSON e, quando há token, o Bearer da sessão. */
export function cabecalhos(token) {
  const cabecalho = { "Content-Type": "application/json" };
  if (token) cabecalho.Authorization = `Bearer ${token}`;
  return cabecalho;
}

/**
 * Entra uma vez e devolve o token.
 *
 * Falha o teste inteiro quando a API não responde ou responde 429: um cenário
 * de carga contra uma API com limite baixo mede o limitador, e o número sairia
 * bonito e falso.
 */
export function entrar() {
  const resposta = http.post(
    `${BASE_URL}/api/v1/auth/login`,
    JSON.stringify({ email: EMAIL, password: SENHA }),
    { headers: { "Content-Type": "application/json" }, tags: { rota: "login" } },
  );

  if (resposta.status === 429) {
    fail(
      "a API respondeu 429 no login: o limite por IP está baixo para carga. " +
        "Suba a API com THROTTLE_LIMIT alto (veja server/perf/README.md).",
    );
  }
  if (resposta.status !== 200) {
    fail(`login falhou com ${resposta.status}: ${resposta.body}`);
  }

  const corpo = resposta.json();
  if (!corpo || !corpo.accessToken) {
    fail("login sem accessToken (2FA ligado nesta conta?). Use PERF_EMAIL de uma conta sem 2FA.");
  }
  return corpo.accessToken;
}

/**
 * Confere que a API não está limitando antes de medir.
 *
 * Cinco requisições seguidas na rota mais leve: se alguma voltar 429, o cenário
 * para aqui, em vez de produzir um relatório de latência de rate limit.
 */
export function conferirLimite(token) {
  const cabecalho = cabecalhos(token);
  for (let i = 0; i < 5; i++) {
    const resposta = http.get(`${BASE_URL}/api/v1/health/live`, { headers: cabecalho });
    if (resposta.status === 429) {
      fail(
        "a API está limitando requisições (429 em /health/live). " +
          "Rode o cenário com THROTTLE_LIMIT alto; senão o número medido é do limitador.",
      );
    }
  }
}
