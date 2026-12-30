/**
 * Estresse: sobe até quebrar, para achar o teto (#832).
 *
 * Não tem limite de latência: o objetivo é descobrir onde a API para de
 * responder, não provar que ela está rápida. O que ele mede é a taxa de
 * chegada em que o erro começa a subir — o número que entra no relatório.
 *
 * `abortOnFail` corta o cenário quando um limite estoura por dois minutos
 * seguidos: sem isso, o k6 continua empurrando requisição numa API já caída.
 */
import http from "k6/http";
import { BASE_URL, cabecalhos, conferirLimite, entrar } from "./lib/ambiente.js";

export const options = {
  scenarios: {
    estresse: {
      executor: "ramping-arrival-rate",
      startRate: 10,
      timeUnit: "1s",
      preAllocatedVUs: 50,
      maxVUs: 400,
      stages: [
        { duration: "1m", target: 50 },
        { duration: "1m", target: 100 },
        { duration: "1m", target: 200 },
        { duration: "1m", target: 400 },
        { duration: "1m", target: 800 },
      ],
    },
  },
  thresholds: {
    // Guarda de segurança do próprio cenário, não meta de produto.
    http_req_failed: [{ threshold: "rate<0.10", abortOnFail: true, delayAbortEval: "30s" }],
  },
};

export function setup() {
  const token = entrar();
  conferirLimite(token);
  return { token };
}

export default function (dados) {
  const resposta = http.get(`${BASE_URL}/api/v1/reports`, {
    headers: cabecalhos(dados.token),
    tags: { rota: "relatorios" },
  });
  if (resposta.status >= 500) {
    console.error(`5xx com ${resposta.timings.duration.toFixed(0)} ms`);
  }
}
