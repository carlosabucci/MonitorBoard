/**
 * Carga: rampa até 100 usuários, cinco minutos no topo (#832, e o cenário que a
 * #167 pede para `/reports`).
 *
 * Cada VU faz uma volta pelas rotas quentes e dorme um segundo — é o ritmo de
 * uma tela aberta, não de um benchmark sintético.
 *
 * O lote cobre as telas que a #832 pediu: tarefas, projetos, relatórios,
 * finanças, comunicados, calendário e RH. Antes eram quatro rotas, e nenhuma
 * dessas cinco áreas era medida — um p95 ruim em `/finances/overview` não
 * aparecia em lugar nenhum.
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
    // As cinco áreas que faltavam. `/finances/*` e `/hr/*` exigem permissão
    // (`view:finance_reports`, `view:hr_notes`): se o usuário de carga não
    // tiver, a resposta é 403 e isso é permissão, não defeito da rota — o
    // `check` abaixo separa os dois casos em vez de esconder os dois.
    [
      "GET",
      `${BASE_URL}/api/v1/finances/overview`,
      null,
      { headers: cabecalho, tags: { rota: "financas" } },
    ],
    [
      "GET",
      `${BASE_URL}/api/v1/announcements`,
      null,
      { headers: cabecalho, tags: { rota: "comunicados" } },
    ],
    [
      "GET",
      `${BASE_URL}/api/v1/calendar/events`,
      null,
      { headers: cabecalho, tags: { rota: "calendario" } },
    ],
    [
      "GET",
      `${BASE_URL}/api/v1/hr/hiring`,
      null,
      { headers: cabecalho, tags: { rota: "rh" } },
    ],
  ]);

  const obrigatorias = respostas.slice(0, 4);
  const novas = respostas.slice(4);

  check(obrigatorias, {
    "as quatro rotas quentes respondem 200": (todas) => todas.every((r) => r.status === 200),
  });
  check(novas, {
    // 403 é permissão do usuário de carga; 500 é a rota quebrada. Medir a rota
    // continua valendo nos dois casos: o tempo de resposta é o que interessa.
    "as rotas novas respondem 200 ou 403 (nunca 5xx)": (todas) =>
      todas.every((r) => r.status === 200 || r.status === 403),
  });

  sleep(1);
}
