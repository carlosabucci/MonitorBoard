/**
 * `/reports` com 100 usuários simultâneos (#167).
 *
 * O relatório é a rota mais cara da API — agrega sete blocos de uma vez — e é a
 * única que hoje pode derrubar a API sozinha. Este cenário mede três coisas:
 *
 * 1. `/reports` sob 100 VUs durante cinco minutos, contra o p95 de 250 ms e o
 *    erro de 1% de `docs/requisitos.json` (via `limites.js`);
 * 2. o efeito **colateral** em `/tasks` durante a mesma janela: o relatório não
 *    pode derrubar o resto, então `/tasks` roda em paralelo, com carga menor, e
 *    tem o mesmo p95 de rota quente;
 * 3. a cauda: p99 de 1 s, que pega o caso em que a média está boa e alguém
 *    espera dois segundos.
 *
 * Não roda em PR e não roda contra produção. O guarda abaixo recusa qualquer
 * host que não seja local: número de carga em ambiente compartilhado mede a
 * sorte do vizinho, e carga contra produção é a única coisa que a issue proíbe
 * sem exceção.
 *
 *   npm run perf:relatorios          # com a API local no ar
 *   npm run perf:relatorio -- k6-summary.json   # vira docs/bench/reports-<data>.md
 */
import { check, sleep } from "k6";
import http from "k6/http";
import { BASE_URL, cabecalhos, conferirLimite, entrar } from "./lib/ambiente.js";
import { LIMITES } from "./limites.js";

/** Só host local. Remoto exige dizer que sabe o que está fazendo. */
const HOSTS_LOCAIS = ["localhost", "127.0.0.1", "[::1]", "monitorboard.localhost"];
function conferirAlvo() {
  const host = new URL(BASE_URL).hostname;
  const permitido = HOSTS_LOCAIS.includes(host) || __ENV.PERF_PERMITIR_REMOTO === "1";
  if (!permitido) {
    throw new Error(
      `carga só roda em host local (recebi "${host}"). ` +
        "Para um ambiente descartável e autorizado, defina PERF_PERMITIR_REMOTO=1. " +
        "Produção não é alvo, em nenhuma hipótese.",
    );
  }
}

export const options = {
  scenarios: {
    // O número da issue: 100 usuários simultâneos no relatório, cinco minutos.
    relatorios: {
      executor: "constant-vus",
      exec: "relatorios",
      vus: 100,
      duration: "5m",
      gracefulStop: "30s",
    },
    // Uma tela de tarefas aberta enquanto o relatório é gerado: é assim que o
    // usuário sente o efeito. Carga menor de propósito — é medida de dano
    // colateral, não de capacidade.
    tarefas_durante: {
      executor: "constant-vus",
      exec: "tarefas",
      vus: 10,
      duration: "5m",
      startTime: "10s",
      gracefulStop: "30s",
    },
  },
  thresholds: {
    ...LIMITES,
    // O cenário inteiro: nenhuma queda de conexão, erro abaixo de 1%.
    http_req_failed: ["rate<0.01"],
  },
};

export function setup() {
  conferirAlvo();
  const token = entrar();
  conferirLimite(token);
  return { token };
}

export function relatorios(dados) {
  const resposta = http.get(`${BASE_URL}/api/v1/reports`, {
    headers: cabecalhos(dados.token),
    tags: { rota: "relatorios" },
  });

  check(resposta, {
    "o relatório responde 200": (r) => r.status === 200,
    "o relatório vem com os sete blocos": (r) => {
      if (r.status !== 200) return false;
      const corpo = r.json();
      return corpo !== null && typeof corpo === "object" && Object.keys(corpo).length >= 7;
    },
  });

  // Uma volta por segundo: é o ritmo de uma tela aberta, não de benchmark.
  sleep(1);
}

export function tarefas(dados) {
  const resposta = http.get(`${BASE_URL}/api/v1/tasks`, {
    headers: cabecalhos(dados.token),
    tags: { rota: "tarefas" },
  });

  check(resposta, { "as tarefas continuam respondendo 200": (r) => r.status === 200 });
  sleep(1);
}
