/**
 * O gate do updater (#876): o que ele reprova e o que ele só reporta.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ENDPOINT_ESPERADO, PUBLICACOES, conferir, transicao } from "./check-updater.mjs";

const CONF_OK = {
  plugins: { updater: { endpoints: [ENDPOINT_ESPERADO], pubkey: "a".repeat(220) } },
};
const RELEASE_OK = PUBLICACOES.map((peca) => `# publica ${peca}`).join("\n");

test("configuração certa passa em tudo", () => {
  const achados = conferir({ conf: CONF_OK, release: RELEASE_OK });
  assert.equal(achados.every((a) => a.ok), true);
  assert.deepEqual(achados.map((a) => a.regra), ["endpoint", "chave", ...PUBLICACOES.map((p) => `release:${p}`)]);
});

test("endpoint do caminho antigo (API) reprova", () => {
  const conf = { plugins: { updater: { endpoints: ["https://monitorboard.onrender.com/api/v1/updates/manifest.json"], pubkey: "a".repeat(220) } } };
  const achados = conferir({ conf, release: RELEASE_OK });
  assert.equal(achados.find((a) => a.regra === "endpoint").ok, false);
});

test("endpoint ausente reprova", () => {
  const achados = conferir({ conf: { plugins: {} }, release: RELEASE_OK });
  assert.equal(achados.find((a) => a.regra === "endpoint").ok, false);
  assert.equal(achados.find((a) => a.regra === "chave").ok, false);
});

test("chave curta reprova: sem assinatura o app recusa a atualização", () => {
  const conf = { plugins: { updater: { endpoints: [ENDPOINT_ESPERADO], pubkey: "abc" } } };
  assert.equal(conferir({ conf, release: RELEASE_OK }).find((a) => a.regra === "chave").ok, false);
});

test("workflow que não publica a assinatura reprova", () => {
  const release = "publica latest.json e nsis";
  const achados = conferir({ conf: CONF_OK, release });
  assert.equal(achados.find((a) => a.regra === "release:.sig").ok, false);
});

test("os binários da transição aparecem como relatório, não como falha", () => {
  assert.deepEqual(transicao("/caminho/que/nao/existe"), []);
  const zips = transicao("/tmp", () => ["MonitorBoard_1.0.0.nsis.zip", "leia-me.txt"]);
  assert.deepEqual(zips, ["MonitorBoard_1.0.0.nsis.zip"]);
});
