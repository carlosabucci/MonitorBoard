/**
 * O medidor da API (#831): as contas, as metas lidas do documento e o caminho
 * inteiro contra uma API de mentira — assim o script é provado sem banco.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { ROTAS, avaliar, formatar, gravar, medir, metas, percentil } from "./bench-api.mjs";

const REQUISITOS = {
  api: [
    { chave: "api-p95", titulo: "p95", meta: 250, medido: null, medidoEm: null },
    { chave: "api-erro", titulo: "erro", meta: 1, medido: null, medidoEm: null },
    { chave: "api-memoria", titulo: "memória", meta: 300, medido: null, medidoEm: null },
  ],
};

test("percentil interpola e aguenta lista vazia", () => {
  assert.equal(percentil([], 95), null);
  assert.equal(percentil([10], 95), 10);
  assert.equal(percentil([10, 20, 30, 40, 50], 50), 30);
  assert.equal(percentil([10, 20, 30, 40, 50], 95), 48);
});

test("as metas vêm do documento, com o padrão quando a chave falta", () => {
  assert.deepEqual(metas(REQUISITOS), { p95: 250, erro: 1, memoria: 300 });
  assert.deepEqual(metas({ api: [] }), { p95: 250, erro: 1, memoria: 300 });
});

test("avaliar marca o que estourou e não aprova o que não foi medido", () => {
  const dentro = avaliar({ p95: 100, erroPct: 0.2, rssMb: 180 }, { p95: 250, erro: 1, memoria: 300 });
  assert.deepEqual(dentro.map((l) => l.ok), [true, true, true]);

  const fora = avaliar({ p95: 900, erroPct: 4, rssMb: null }, { p95: 250, erro: 1, memoria: 300 });
  assert.deepEqual(fora.map((l) => l.ok), [false, false, false]);
});

test("gravar atualiza só as linhas da API, com a data", () => {
  const novo = gravar(REQUISITOS, { p95: 120, erroPct: 0, rssMb: 150, data: "2026-12-30" });
  assert.equal(novo.api[0].medido, 120);
  assert.equal(novo.api[2].medido, 150);
  assert.equal(novo.api[0].medidoEm, "2026-12-30");
  assert.equal(REQUISITOS.api[0].medido, null, "o original não é mutado");
});

test("o relatório diz quando a memória não foi medida", () => {
  const texto = formatar(
    { data: "2026-12-30", requisicoes: 300, p50: 10, p95: 20, p99: 30, erroPct: 0, rssMb: null },
    avaliar({ p95: 20, erroPct: 0, rssMb: null }, { p95: 250, erro: 1, memoria: 300 }),
  );
  assert.match(texto, /não medido/u);
  assert.match(texto, /OBSERVABILITY_TOKEN/u);
});

test("medir percorre login, rotas quentes e health numa API de mentira", async () => {
  const visto = [];
  const servidor = createServer((req, res) => {
    visto.push(req.url);
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/v1/auth/login") return res.end(JSON.stringify({ accessToken: "tok" }));
    if (req.url === "/api/v1/health") {
      return res.end(JSON.stringify({ status: "ok", checks: { memory: { status: "ok", rssMb: 123, detail: "heap em 40 MB de 512 MB" } } }));
    }
    res.end(JSON.stringify([]));
  });
  await new Promise((ok) => servidor.listen(0, ok));
  const { port } = servidor.address();

  try {
    const medido = await medir({ base: `http://127.0.0.1:${port}`, requisicoes: 3, email: "a@b.c", senha: "x", token: "" });
    assert.equal(medido.requisicoes, ROTAS.length * 3);
    assert.equal(medido.erroPct, 0);
    assert.equal(medido.rssMb, 123);
    assert.ok(medido.p95 >= 0);
    // login + aquecimento (3 rotas) + 3 voltas + health
    assert.equal(visto.filter((u) => u === "/api/v1/health").length, 1);
    assert.equal(visto.length, ROTAS.length * 4 + 2);
  } finally {
    await new Promise((ok) => servidor.close(ok));
  }
});
