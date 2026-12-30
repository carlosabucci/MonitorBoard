import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { analisarAdrs, avaliar, formatar } from "./check-adrs.mjs";

function arvore(arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), "adr-"));
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    const alvo = join(raiz, caminho);
    mkdirSync(dirname(alvo), { recursive: true });
    writeFileSync(alvo, conteudo);
  }
  return raiz;
}

const ADR = `# ADR 0001 — Uma decisão

- **Status**: aceito
- **Data**: 30/12/2026
- **Issues**: #1

## Contexto

O problema.

## Decisão

A escolha.

## Alternativas consideradas

- A outra.

## Consequências

O custo.
`;

const INDICE = `# ADRs

- [0001 — Uma decisão](0001-uma-decisao.md)
`;

const violacoes = (raiz, id) => analisarAdrs(raiz).regras.find((r) => r.id === id).violacoes;

test("ADR completo e indexado passa", () => {
  const raiz = arvore({ "docs/adr/0001-uma-decisao.md": ADR, "docs/adr/README.md": INDICE });
  assert.equal(avaliar(analisarAdrs(raiz)).codigo, 0);
});

test("A1: arquivo fora do padrão reprova", () => {
  const raiz = arvore({ "docs/adr/adr-1.md": ADR, "docs/adr/README.md": INDICE });
  assert.equal(violacoes(raiz, "A1").length, 1);
});

test("A2: primeira linha sem o número do arquivo reprova", () => {
  const raiz = arvore({
    "docs/adr/0001-uma-decisao.md": ADR.replace("# ADR 0001", "# ADR 0002"),
    "docs/adr/README.md": INDICE,
  });
  assert.equal(violacoes(raiz, "A2").length, 1);
});

test("A3: sem Status reprova", () => {
  const raiz = arvore({
    "docs/adr/0001-uma-decisao.md": ADR.replace("- **Status**: aceito\n", ""),
    "docs/adr/README.md": INDICE,
  });
  assert.equal(violacoes(raiz, "A3").length, 1);
});

test("A4: sem Consequências reprova", () => {
  const raiz = arvore({
    "docs/adr/0001-uma-decisao.md": ADR.split("## Consequências")[0],
    "docs/adr/README.md": INDICE,
  });
  assert.equal(violacoes(raiz, "A4").length, 1);
});

test("A5: sem Alternativas é aviso, não gate", () => {
  const semAlternativas = ADR.replace(
    /## Alternativas consideradas[\s\S]*?(?=## Consequências)/,
    "",
  );
  const raiz = arvore({
    "docs/adr/0001-uma-decisao.md": semAlternativas,
    "docs/adr/README.md": INDICE,
  });
  const regra = analisarAdrs(raiz).regras.find((r) => r.id === "A5");
  assert.equal(regra.gate, false);
  assert.equal(regra.violacoes.length, 1);
  assert.equal(avaliar(analisarAdrs(raiz)).codigo, 0);
});

test("A6: numeração com buraco reprova", () => {
  const raiz = arvore({
    "docs/adr/0002-uma-decisao.md": ADR.replace("# ADR 0001", "# ADR 0002"),
    "docs/adr/README.md": INDICE.replace("0001-uma-decisao.md", "0002-uma-decisao.md"),
  });
  assert.equal(violacoes(raiz, "A6").length, 1);
});

test("A7: ADR não indexado reprova", () => {
  const raiz = arvore({ "docs/adr/0001-uma-decisao.md": ADR, "docs/adr/README.md": "# ADRs\n" });
  assert.equal(violacoes(raiz, "A7").length, 1);
});

test("A7: link quebrado no índice reprova", () => {
  const raiz = arvore({
    "docs/adr/0001-uma-decisao.md": ADR,
    "docs/adr/README.md": `${INDICE}- [0009 — Fantasma](0009-fantasma.md)\n`,
  });
  assert.equal(violacoes(raiz, "A7").length, 1);
});

test("formatar resume gate e aviso", () => {
  const raiz = arvore({ "docs/adr/0001-uma-decisao.md": ADR, "docs/adr/README.md": INDICE });
  assert.match(
    formatar(analisarAdrs(raiz)),
    /adr: \d+ gate\(s\) ok, \d+ ocorrência\(s\) em regra de dívida/,
  );
});
