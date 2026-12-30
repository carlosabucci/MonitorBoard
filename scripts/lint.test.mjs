import assert from "node:assert/strict";
import { test } from "node:test";
import { ETAPAS, lerResumo, regrasComDiagnostico, regrasNomeadasNaConfig, resumoDaRampa } from "./lint.mjs";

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

test("lê as regras que apareceram nos diagnósticos", () => {
  const saida = [
    "apps/desktop/src/x.tsx:12:3 lint/correctness/noUnusedVariables ━━━━━━━━",
    "apps/desktop/src/y.tsx:4:1 lint/a11y/useButtonType ━━━━━━━━",
    "server/nest-api/src/z.ts:9:2 lint/suspicious/noExplicitAny ━━━━━━━━",
  ].join("\n");
  assert.deepEqual(
    [...regrasComDiagnostico(saida)].sort(),
    ["lint/a11y/useButtonType", "lint/correctness/noUnusedVariables", "lint/suspicious/noExplicitAny"],
  );
});

test("lê as regras nomeadas no biome.json, ignorando o preset e as desligadas", () => {
  const nomes = regrasNomeadasNaConfig(() =>
    JSON.stringify({
      linter: {
        rules: {
          preset: "recommended",
          correctness: { noUnusedImports: "error", noUnusedVariables: "off" },
          a11y: { useButtonType: "error" },
        },
      },
    }),
  );
  assert.deepEqual(nomes, ["lint/correctness/noUnusedImports", "lint/a11y/useButtonType"]);
});

test("a rampa diz quais regras nomeadas estão em zero", () => {
  const nomeadas = ["lint/a11y/useButtonType", "lint/correctness/noUnusedImports"];
  assert.match(
    resumoDaRampa(nomeadas, new Set(["lint/a11y/useButtonType"])),
    /1 de 2 regra\(s\) nomeada\(s\) em zero — correctness\/noUnusedImports/,
  );
  assert.match(
    resumoDaRampa(nomeadas, new Set(nomeadas)),
    /0 de 2 regra\(s\) nomeada\(s\) em zero/,
  );
});
