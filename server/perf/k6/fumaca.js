/**
 * Fumaça: um usuário, uma volta, confere que a API responde e que o formato é o
 * esperado (#832).
 *
 * É o primeiro cenário a rodar depois de subir o ambiente: se este falhar, os
 * outros dois não têm o que medir.
 */

import { check } from "k6";
import http from "k6/http";
import { BASE_URL, cabecalhos, entrar } from "./lib/ambiente.js";

export const options = {
  vus: 1,
  iterations: 1,
  thresholds: { checks: ["rate==1"] },
};

export function setup() {
  return { token: entrar() };
}

export default function (dados) {
  const cabecalho = cabecalhos(dados.token);

  const saude = http.get(`${BASE_URL}/api/v1/health`, {
    headers: cabecalho,
    tags: { rota: "saude" },
  });
  check(saude, {
    "health responde 200": (r) => r.status === 200,
    "health diz que está de pé": (r) => r.json("status") !== undefined,
  });

  for (const [rota, caminho] of [
    ["tarefas", "/api/v1/tasks"],
    ["projetos", "/api/v1/projects"],
    ["relatorios", "/api/v1/reports"],
  ]) {
    const resposta = http.get(`${BASE_URL}${caminho}`, { headers: cabecalho, tags: { rota } });
    check(resposta, {
      [`${caminho} responde 200`]: (r) => r.status === 200,
      [`${caminho} devolve JSON`]: (r) => r.headers["Content-Type"]?.includes("application/json"),
    });
  }
}
