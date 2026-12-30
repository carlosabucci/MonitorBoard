/**
 * O gate do proxy (#956): rota apontando para serviço que não existe, porta
 * errada e falta de fallback reprovam; o conjunto certo passa.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { conferir, rotas, servicos } from "./check-proxy.mjs";

const CADDY_OK = `monitorboard.localhost {
\thandle /api/v1/attachments/* {
\t\treverse_proxy backend-rust:8080
\t}
\thandle /api/* {
\t\treverse_proxy api:3000
\t}
}`;

const COMPOSE_OK = `services:
  api:
    ports:
      - '3000:3000'
  backend-rust:
    ports:
      - '8080:8080'
`;

test("lê cada handle com o serviço e a porta", () => {
  assert.deepEqual(rotas(CADDY_OK), [
    { caminho: "/api/v1/attachments/*", servico: "backend-rust", porta: 8080 },
    { caminho: "/api/*", servico: "api", porta: 3000 },
  ]);
});

test("lê os serviços e a porta de container do Compose", () => {
  const mapa = servicos(COMPOSE_OK);
  assert.equal(mapa.get("api"), 3000);
  assert.equal(mapa.get("backend-rust"), 8080);
});

test("o conjunto certo passa", () => {
  const achados = conferir({ caddyfile: CADDY_OK, compose: COMPOSE_OK });
  assert.equal(achados.every((a) => a.ok), true);
});

test("serviço que não existe no Compose reprova", () => {
  const caddy = CADDY_OK.replace("backend-rust:8080", "rust-api:8080");
  const achados = conferir({ caddyfile: caddy, compose: COMPOSE_OK });
  assert.equal(achados.find((a) => a.regra.includes("attachments")).ok, false);
});

test("porta que não é a do serviço reprova", () => {
  const caddy = CADDY_OK.replace("backend-rust:8080", "backend-rust:9000");
  const achados = conferir({ caddyfile: caddy, compose: COMPOSE_OK });
  assert.equal(achados.find((a) => a.regra.includes("attachments")).ok, false);
});

test("sem o fallback /api/* o app perde a origem única", () => {
  const caddy = CADDY_OK.replace(/handle \/api\/\* \{[\s\S]*?\n\t\}/u, "");
  const achados = conferir({ caddyfile: caddy, compose: COMPOSE_OK });
  assert.equal(achados.find((a) => a.regra === "fallback /api/*").ok, false);
});
