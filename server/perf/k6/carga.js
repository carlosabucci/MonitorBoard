/**
 * Carga: rampa até 100 usuários, cinco minutos no topo (#832, e o cenário que a
 * #167 pede para `/reports`).
 *
 * Cada VU faz uma volta pelas rotas quentes e dorme um segundo — é o ritmo de
 * uma tela aberta, não de um benchmark sintético.
 */

import { check, sleep } from "k6";
import http from "k6/http";
import { BASE_URL, cabecalhos, conferirLimite, entrar } from "./lib/ambiente.js";
import { LIMITES } from "./limites.js";

export const options = {
  scenarios: {
    carga: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "1m", target: 100 },
        { duration: "3m", target: 100 },
        { duration: "1m", target: 0 },
      ],
      gracefulRampDown: "30s",
    },
  },
  thresholds: LIMITES,
};

export function setup() {
  const token = entrar();
  conferirLimite(token);
  return { token };
}

export default function (dados) {
  const cabecalho = cabecalhos(dados.token);

  const respostas = http.batch([
    ["GET", `${BASE_URL}/api/v1/tasks`, null, { headers: cabecalho, tags: { rota: "tarefas" } }],
    [
      "GET",
      `${BASE_URL}/api/v1/projects`,
      null,
      { headers: cabecalho, tags: { rota: "projetos" } },
    ],
    [
      "GET",
      `${BASE_URL}/api/v1/reports`,
      null,
      { headers: cabecalho, tags: { rota: "relatorios" } },
    ],
    [
      "GET",
      `${BASE_URL}/api/v1/health/live`,
      null,
      { headers: cabecalho, tags: { rota: "saude" } },
    ],
  ]);

  check(respostas, {
    "as quatro rotas respondem 200": (todas) => todas.every((r) => r.status === 200),
  });

  sleep(1);
}
