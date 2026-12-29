import assert from "node:assert/strict";
import { test } from "node:test";
import { resumir, tabelaMarkdown } from "./qualidade.mjs";

const diag = (category, severity, path = "src/a.ts") => ({
  category,
  severity,
  location: { path },
});

test("conta por regra e por gravidade", () => {
  const resumo = resumir([
    diag("lint/a11y/useButtonType", "error"),
    diag("lint/a11y/useButtonType", "error", "src/b.tsx"),
    diag("lint/style/useTemplate", "warning"),
    diag("format", "error"),
  ]);
  assert.equal(resumo.total, 4);
  assert.equal(resumo.erros, 3);
  assert.equal(resumo.avisos, 1);
  assert.equal(resumo.arquivos, 2);
  const useButtonType = resumo.regras.find((r) => r.regra === "lint/a11y/useButtonType");
  assert.deepEqual(useButtonType, {
    regra: "lint/a11y/useButtonType",
    erros: 2,
    avisos: 0,
    outros: 0,
    total: 2,
  });
});

test("ordena da regra com mais ocorrência para a com menos", () => {
  const resumo = resumir([
    diag("lint/a", "error"),
    diag("lint/b", "error"),
    diag("lint/b", "error"),
    diag("lint/b", "warning"),
  ]);
  assert.deepEqual(
    resumo.regras.map((r) => r.regra),
    ["lint/b", "lint/a"],
  );
});

test("diagnóstico sem categoria não vira regra vazia", () => {
  const resumo = resumir([{ severity: "error" }]);
  assert.equal(resumo.regras[0].regra, "sem-categoria");
  assert.equal(resumo.total, 1);
});

test("tabela traz cabeçalho, contagem e o corte do --top", () => {
  const resumo = resumir([
    diag("lint/a", "error"),
    diag("lint/b", "error"),
    diag("lint/b", "error"),
    diag("lint/c", "warning"),
  ]);
  const completa = tabelaMarkdown(resumo);
  assert.match(completa, /\| regra \| erros \| avisos \| info \| total \|/);
  assert.match(completa, /\| `lint\/b` \| 2 \| 0 \| 0 \| 2 \|/);
  assert.match(completa, /4 diagnósticos em 1 arquivos — 3 erro\(s\), 1 aviso\(s\)/);

  const cortada = tabelaMarkdown(resumo, { top: 1 });
  assert.match(cortada, /lint\/b/);
  assert.doesNotMatch(cortada, /lint\/a/);
  assert.match(cortada, /mais 2 regra\(s\) fora da tabela/);
});
