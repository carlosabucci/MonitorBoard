/**
 * As partes do `k8s-local.mjs` que não precisam de cluster (#843): a lista de
 * ferramentas que faltam e a leitura da saída do `kind get clusters`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CLUSTER, clusterExiste, faltando, tem } from "./k8s-local.mjs";

test("o cluster do projeto é o padrão", () => {
  assert.equal(CLUSTER, "monitorboard");
});

test("lista só o que falta, na ordem de instalação", () => {
  const semNada = faltando(() => false).map(({ comando }) => comando);
  assert.deepEqual(semNada, ["docker", "kind", "kubectl"]);

  const soSemKind = faltando((comando) => comando !== "kind").map(({ comando }) => comando);
  assert.deepEqual(soSemKind, ["kind"]);

  assert.deepEqual(
    faltando(() => true),
    [],
  );
});

test("reconhece o cluster na saída do kind, sem casar prefixo", () => {
  assert.equal(clusterExiste("monitorboard\noutro\n"), true);
  assert.equal(clusterExiste("monitorboard-antigo\n"), false);
  assert.equal(clusterExiste(""), false);
});

test("tem() não explode quando o binário não existe", () => {
  assert.equal(tem("comando-que-nao-existe-xyz"), false);
});
