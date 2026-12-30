import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { analisarHarness, avaliar, caminhosCitados, LIMITE_LINHAS } from "./check-harness.mjs";

function arvore(arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), "harness-"));
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    const alvo = join(raiz, caminho);
    mkdirSync(dirname(alvo), { recursive: true });
    writeFileSync(alvo, conteudo);
  }
  return raiz;
}

const CLAUDE =
  "# CLAUDE.md\n\nO app mora em `apps/desktop/src` e o desenho em `docs/architecture.md`.\n";

const MINIMA = {
  "CLAUDE.md": CLAUDE,
  "README.md": "# MonitorBoard\n",
  "CONTRIBUTING.md": "# Como contribuir\n",
  "apps/desktop/src/main.tsx": "export {};\n",
  "docs/architecture.md": "# Arquitetura\n",
};

const violacoes = (raiz, id) => analisarHarness(raiz).regras.find((r) => r.id === id).violacoes;

test("harness no formato passa", () => {
  assert.equal(avaliar(analisarHarness(arvore(MINIMA))).codigo, 0);
});

test("H1: sem CLAUDE.md reprova", () => {
  const raiz = arvore({ "README.md": "# x\n" });
  assert.equal(violacoes(raiz, "H1").length, 1);
  assert.equal(avaliar(analisarHarness(raiz)).codigo, 1);
});

test("H2: CLAUDE.md acima do orçamento reprova", () => {
  const longo = `${"linha\n".repeat(LIMITE_LINHAS + 1)}`;
  const raiz = arvore({ ...MINIMA, "CLAUDE.md": longo });
  assert.equal(violacoes(raiz, "H2").length, 1);
});

test("H3: quarto .md na raiz reprova", () => {
  const raiz = arvore({ ...MINIMA, "NOTAS.md": "# notas\n" });
  assert.equal(violacoes(raiz, "H3").length, 1);
});

test("H4: caminho citado que não existe reprova", () => {
  const raiz = arvore({ ...MINIMA, "CLAUDE.md": `${CLAUDE}\nVer \`docs/nao-existe.md\`.\n` });
  const achados = violacoes(raiz, "H4");
  assert.equal(achados.length, 1);
  assert.match(achados[0].detalhe, /docs\/nao-existe\.md/);
});

test("caminhosCitados ignora comando, glob e nome solto", () => {
  const citados = caminhosCitados(
    "`npm run estrutura`, `src`, `Button`, `apps/desktop/src`, `README.md`, `packages/*`",
  );
  assert.deepEqual(citados, ["apps/desktop/src", "README.md"]);
});
