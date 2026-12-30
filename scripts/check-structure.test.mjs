import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { analisar, avaliar, formatar, linhasQueCasam, projetoDoApp } from "./check-structure.mjs";

/** Cria uma árvore temporária a partir de { caminho: conteúdo }. */
function arvore(arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), "estrutura-"));
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    const alvo = join(raiz, caminho);
    mkdirSync(dirname(alvo), { recursive: true });
    writeFileSync(alvo, conteudo);
  }
  return raiz;
}

const MINIMA = {
  "apps/desktop/src/main.tsx": "export const a = 1;\n",
  "apps/desktop/src/App.tsx": "export const b = 2;\n",
  "README.md": "# MonitorBoard\n",
  "package.json": "{}\n",
};

const violacoes = (raiz, id) => analisar(raiz).regras.find((r) => r.id === id).violacoes;

test("árvore mínima passa em tudo", () => {
  const raiz = arvore(MINIMA);
  const resultado = analisar(raiz);
  assert.equal(avaliar(resultado).codigo, 0);
  assert.deepEqual(
    resultado.regras.filter((r) => r.violacoes.length > 0).map((r) => r.id),
    [],
  );
});

test("R1: Tauri fora de src/platform reprova, dentro não", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/App.tsx": 'import { invoke } from "@tauri-apps/api/core";\n',
    "apps/desktop/src/platform/tauri.ts": 'import { invoke } from "@tauri-apps/api/core";\n',
  });
  const achados = violacoes(raiz, "R1");
  assert.equal(achados.length, 1);
  assert.equal(achados[0].arquivo, "src/App.tsx");
  assert.equal(achados[0].linha, 1);
});

test("R1 zerou na fatia 1: virou gate e reprova sem --estrito", () => {
  // A fatia 0 mediu 7 ocorrências de Tauri fora de `src/platform`; a fatia 1
  // moveu todas, e a rampa da #219 diz que regra zerada passa a ser gate. O
  // teste antigo afirmava o contrário ("não é gate enquanto há dívida") e
  // quebrou exatamente porque a dívida acabou — que é o desfecho desejado.
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/App.tsx": 'import "@tauri-apps/api/window";\n',
  });
  assert.equal(avaliar(analisar(raiz)).codigo, 1);
  assert.equal(avaliar(analisar(raiz, { estrito: true })).codigo, 1);
});

test("R1 sem violação passa, com ou sem --estrito", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/platform/tauri.ts": 'import "@tauri-apps/api/window";\n',
  });
  assert.equal(avaliar(analisar(raiz)).codigo, 0);
  assert.equal(avaliar(analisar(raiz, { estrito: true })).codigo, 0);
});

test("R2: componente que importa feature reprova", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/components/x.tsx": 'import { y } from "../features/todo/y";\n',
  });
  assert.equal(violacoes(raiz, "R2").length, 1);
});

test("R3: página que importa outra página reprova", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/pages/a.tsx": 'import { b } from "../pages/b";\n',
  });
  assert.equal(violacoes(raiz, "R3").length, 1);
});

test("R4: lib com node: e com fetch reprova", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/lib/a.ts":
      'import { readFileSync } from "node:fs";\nconst r = await fetch("/x");\n',
  });
  assert.equal(violacoes(raiz, "R4").length, 2);
});

test("R4: lib pura passa", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/lib/a.ts": "export const soma = (a: number, b: number) => a + b;\n",
  });
  assert.equal(violacoes(raiz, "R4").length, 0);
});

test("R5: feature que importa página reprova", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/features/todo/x.tsx": 'import { p } from "../../pages/painel";\n',
  });
  assert.equal(violacoes(raiz, "R5").length, 1);
});

test("R6: mocks só em main.tsx e em teste", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/main.tsx": 'import { server } from "@monitorboard/mocks/server";\n',
    "apps/desktop/src/Gestao.tsx": 'import { fixtures } from "@monitorboard/mocks";\n',
    "apps/desktop/src/api.test.ts": 'import { fixtures } from "@monitorboard/mocks";\n',
  });
  const achados = violacoes(raiz, "R6");
  assert.equal(achados.length, 1);
  assert.equal(achados[0].arquivo, "src/Gestao.tsx");
});

test("R7: caminho relativo até packages reprova no src, mas não no vite.config", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/src/x.ts": 'const p = join(__dirname, "../../packages/ui-kit/src/base.css");\n',
    "apps/desktop/vite.config.ts":
      'const alias = path.resolve(__dirname, "../../packages/ui-kit/src/index.ts");\n',
  });
  const achados = violacoes(raiz, "R7");
  assert.equal(achados.length, 1);
  assert.equal(achados[0].arquivo, "src/x.ts");
});

test("R8: pacote que importa o app reprova", () => {
  const raiz = arvore({
    ...MINIMA,
    "packages/ui-kit/src/a.ts": 'import { x } from "../../../apps/desktop/src/x";\n',
  });
  assert.equal(violacoes(raiz, "R8").length, 1);
});

test("R9: arquivo solto no src é dívida, não gate", () => {
  const raiz = arvore({ ...MINIMA, "apps/desktop/src/Qualquer.tsx": "export const c = 3;\n" });
  assert.equal(violacoes(raiz, "R9").length, 1);
  assert.equal(avaliar(analisar(raiz)).codigo, 0);
});

test("R10: pasta fora da lista branca na raiz reprova", () => {
  const raiz = arvore({ ...MINIMA, "tmp/lixo.txt": "x" });
  const achados = violacoes(raiz, "R10");
  assert.equal(achados.length, 1);
  assert.equal(avaliar(analisar(raiz)).codigo, 1);
});

test("R11: crates/domain com I/O reprova", () => {
  const raiz = arvore({
    ...MINIMA,
    "apps/desktop/crates/domain/src/lib.rs": "use reqwest::Client;\n",
    "apps/desktop/crates/shell/src/adapters/http.rs": "use reqwest::Client;\n",
  });
  const achados = violacoes(raiz, "R11");
  assert.equal(achados.length, 1);
  assert.equal(achados[0].arquivo, "crates/domain/src/lib.rs");
});

test("R12: .env reprova, .env.example não", () => {
  const raiz = arvore({
    ...MINIMA,
    ".env": "SEGREDO=1\n",
    "server/nest-api/.env.example": "DATABASE_URL=\n",
  });
  const achados = violacoes(raiz, "R12");
  assert.equal(achados.length, 1);
  assert.equal(achados[0].arquivo, ".env");
});

test("projetoDoApp: apps/web quando a UI já migrou", () => {
  assert.equal(projetoDoApp(arvore({ "apps/web/src/main.tsx": "x" })), "apps/web");
  assert.equal(projetoDoApp(arvore(MINIMA)), "apps/desktop");
});

test("formatar mostra FALHA na regra de gate violada", () => {
  const raiz = arvore({ ...MINIMA, "tmp/lixo.txt": "x" });
  assert.match(formatar(analisar(raiz)), /FALHA R10/);
});

test("linhasQueCasam devolve a linha de cada ocorrência", () => {
  assert.deepEqual(linhasQueCasam("a\nfetch(1)\nb\nfetch(2)", /fetch\(/), [2, 4]);
});
