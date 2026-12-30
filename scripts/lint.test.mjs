import assert from "node:assert/strict";
import { test } from "node:test";
import { ETAPAS, lerResumo } from "./lint.mjs";

test("lê o resumo do ESLint", () => {
  assert.equal(lerResumo("✖ 513 problems (471 errors, 42 warnings)"), "513 problema(s) (471 errors, 42 warnings)");
  assert.equal(lerResumo("✖ 1 problem (1 error, 0 warnings)"), "1 problema(s) (1 error, 0 warnings)");
});

test("reconhece saída limpa do Biome", () => {
  assert.equal(lerResumo("Checked 349 files in 1.2s. No fixes applied."), "sem problemas");
  assert.equal(lerResumo("qualquer outra coisa"), null);
});

test("não confunde arquivo checado com ausência de problema", () => {
  const saida = "Checked 461 files in 837ms. No fixes applied.\nFound 1764 errors.\nFound 1529 warnings.\nFound 49 infos.";
  assert.equal(lerResumo(saida), "1764 erro(s), 1529 aviso(s)");
});

test("só o app é gate; api e Biome são relatório", () => {
  assert.deepEqual(
    ETAPAS.map((e) => [e.nome.split(" ")[0], e.gate]),
    [["app", true], ["api", false], ["repo", false]],
  );
});
