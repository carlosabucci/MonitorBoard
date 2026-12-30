import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ETAPAS,
  biomeIndicaProblemas,
  contagemBiome,
  lerResumo,
  rampaDaSaida,
  regrasComDiagnostico,
  regrasNomeadasNaConfig,
  resumoDaRampa,
} from "./lint.mjs";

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

test("conta erros e avisos do Biome", () => {
  assert.deepEqual(contagemBiome("Found 1764 errors.\nFound 1529 warnings.\nFound 49 infos."), { erros: 1764, avisos: 1529 });
  assert.deepEqual(contagemBiome("Checked 349 files in 1.2s. No fixes applied."), { erros: 0, avisos: 0 });
});

test("separa saída limpa de parser que não leu as regras", () => {
  assert.equal(biomeIndicaProblemas("Checked 349 files in 1.2s. No fixes applied."), false);
  assert.equal(biomeIndicaProblemas("Found 1764 errors."), true);
  assert.equal(biomeIndicaProblemas("Found 3 warnings."), true);
});

test("com problema e nenhuma regra lida, a rampa não anuncia tudo em zero", () => {
  const nomeadas = ["lint/a11y/useButtonType", "lint/correctness/noUnusedImports"];
  // Cabeçalho de diagnóstico que o parser não reconhece: nenhuma regra lida,
  // mas o Biome acusou 1764 erros. Sem a guarda do #780, esta chamada imprimia
  // "2 de 2 em zero" — o sinal de "pode promover a gate".
  const saida = "Found 1764 errors.\nFound 1529 warnings.\nFound 49 infos.";
  assert.deepEqual([...regrasComDiagnostico(saida)], []);

  const linha = resumoDaRampa(nomeadas, regrasComDiagnostico(saida), biomeIndicaProblemas(saida));
  assert.match(linha, /não deu para ler as regras do Biome/u);
  assert.doesNotMatch(linha, /de \d+ regra\(s\) nomeada\(s\) em zero/u);

  // A mesma saída vazia, com o Biome limpo, continua sendo "tudo em zero".
  assert.match(
    resumoDaRampa(nomeadas, new Set(), biomeIndicaProblemas("Checked 349 files in 1.2s. No fixes applied.")),
    /2 de 2 regra\(s\) nomeada\(s\) em zero/u,
  );
});

test("saída do Biome que não trouxe nem resumo também não anuncia rampa", () => {
  const nomeadas = ["lint/a11y/useButtonType"];
  // Comando que falhou (npx fora do ar, saída vazia): lerResumo devolve null.
  assert.equal(lerResumo(""), null);
  const linha = resumoDaRampa(nomeadas, regrasComDiagnostico(""), lerResumo("") !== "sem problemas");
  assert.match(linha, /não deu para ler as regras do Biome/u);
  assert.doesNotMatch(linha, /de \d+ regra\(s\) nomeada\(s\) em zero/u);
});

test("a ligação da saída do Biome com a rampa é a testada, não só a conta", () => {
  const nomeadas = ["lint/a11y/useButtonType", "lint/correctness/noUnusedImports"];
  // Saída limpa: conta de verdade, todas em zero.
  assert.match(rampaDaSaida("Checked 349 files in 1.2s. No fixes applied.", nomeadas), /2 de 2 regra\(s\) nomeada\(s\) em zero/u);
  // Regra aparecendo: sai da conta.
  assert.match(
    rampaDaSaida("x.tsx:1:1 lint/a11y/useButtonType ━━━\nFound 1 errors.", nomeadas),
    /1 de 2 regra\(s\) nomeada\(s\) em zero — correctness\/noUnusedImports/u,
  );
  // Problema sem cabeçalho reconhecido: não anuncia rampa.
  assert.match(rampaDaSaida("Found 1764 errors.", nomeadas), /não deu para ler as regras do Biome/u);
});
