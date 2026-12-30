#!/usr/bin/env node
/**
 * O harness do repositório — `CLAUDE.md`, a raiz e os caminhos que ele cita.
 *
 * `CLAUDE.md` é a única fonte de verdade para agente neste repositório: se ele
 * cresce sem limite ninguém lê, se ele cita caminho que não existe ele mente, e
 * se a raiz ganha um `.md` novo a verdade volta a ter dois lugares. Este script
 * confere as três coisas.
 *
 * Uso:
 *   node scripts/check-harness.mjs
 *   node scripts/check-harness.mjs --detalhado
 *   node scripts/check-harness.mjs --json
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { avaliar as avaliarRegras, formatarRegras, rodarCli } from "./estrutura-relatorio.mjs";

/** Orçamento do arquivo: acima disso, ele deixa de ser lido. */
export const LIMITE_LINHAS = 220;

/** `.md` que podem existir na raiz: um para humano, um para contribuir, um para agente. */
export const MD_DA_RAIZ = new Set(["README.md", "CONTRIBUTING.md", "CLAUDE.md"]);

const R = (id, titulo, gate, verificar) => ({ id, titulo, gate, verificar });

/** Primeiro segmento de um caminho de repositório: sem isso, `src` e `Button` seriam caminho. */
export const RAIZES_DE_CAMINHO = new Set([
  "apps",
  "packages",
  "server",
  "docs",
  "scripts",
  ".github",
]);

/** Arquivos da raiz que o CLAUDE.md pode citar. */
export const ARQUIVOS_DA_RAIZ = new Set([
  "README.md",
  "CONTRIBUTING.md",
  "CLAUDE.md",
  "package.json",
  "biome.json",
  "LICENSE",
]);

/** Caminhos de repositório citados em `crase`: começam numa raiz conhecida ou são arquivo da raiz. */
export function caminhosCitados(texto) {
  const saida = new Set();
  for (const [, bruto] of texto.matchAll(/`([^`\n]+)`/g)) {
    const caminho = bruto.trim().replace(/\/$/, "");
    if (caminho.includes(" ") || /[*<>|{}]/.test(caminho)) continue; // comando, glob ou exemplo
    const primeiro = caminho.split("/")[0];
    if (!RAIZES_DE_CAMINHO.has(primeiro) && !ARQUIVOS_DA_RAIZ.has(caminho)) continue;
    saida.add(caminho);
  }
  return [...saida];
}

export const REGRAS = [
  R("H1", "CLAUDE.md existe na raiz", true, (c) =>
    existsSync(c.claude) ? [] : [{ arquivo: "CLAUDE.md" }],
  ),
  R("H2", `CLAUDE.md cabe em ${LIMITE_LINHAS} linhas`, true, (c) => {
    if (!existsSync(c.claude)) return [];
    const linhas = readFileSync(c.claude, "utf8").split("\n").length;
    return linhas > LIMITE_LINHAS ? [{ arquivo: "CLAUDE.md", detalhe: `${linhas} linhas` }] : [];
  }),
  R("H3", "a raiz só tem README, CONTRIBUTING e CLAUDE", true, (c) => {
    const saida = [];
    for (const nome of readdirSync(c.raiz)) {
      if (!nome.endsWith(".md")) continue;
      if (!MD_DA_RAIZ.has(nome)) saida.push({ arquivo: nome, detalhe: "a raiz já tem três .md" });
    }
    return saida;
  }),
  R("H4", "todo caminho citado no CLAUDE.md existe", true, (c) => {
    if (!existsSync(c.claude)) return [];
    const texto = readFileSync(c.claude, "utf8");
    return caminhosCitados(texto)
      .filter((caminho) => !existsSync(join(c.raiz, caminho)))
      .map((caminho) => ({ arquivo: "CLAUDE.md", detalhe: `não existe: ${caminho}` }));
  }),
];

export function analisarHarness(raiz = ".") {
  const contexto = { raiz, claude: join(raiz, "CLAUDE.md") };
  return {
    regras: REGRAS.map((r) => ({
      id: r.id,
      titulo: r.titulo,
      gate: r.gate,
      violacoes: r.verificar(contexto),
    })),
  };
}

export const avaliar = (resultado) => avaliarRegras(resultado.regras);

export const formatar = (resultado, opcoes = {}) =>
  formatarRegras(resultado.regras, { titulo: "harness", exemplos: 8, ...opcoes });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await rodarCli({
    analisar: analisarHarness,
    titulo: "harness",
    mensagemOk: "ok: harness dentro do orçamento, raiz limpa e caminho citado existe.",
  });
}
