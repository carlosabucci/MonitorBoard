#!/usr/bin/env node
/**
 * Formato e índice dos ADRs — `docs/adr/`.
 *
 * O ADR é a decisão registrada; se ele pode nascer sem status, sem data ou sem
 * a alternativa descartada, ele vira opinião com título bonito. Este script
 * confere o que o TEMPLATE promete e o que o README indexa.
 *
 * Uso:
 *   node scripts/check-adrs.mjs
 *   node scripts/check-adrs.mjs --detalhado
 *   node scripts/check-adrs.mjs --json
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { avaliar as avaliarRegras, formatarRegras, rodarCli } from "./estrutura-relatorio.mjs";

const SECOES_OBRIGATORIAS = [
  { id: "contexto", titulo: "## Contexto", padrao: /^## Contexto\s*$/m },
  { id: "decisao", titulo: "## Decisão", padrao: /^## Decis(ão|ões)\s*$/m },
  { id: "consequencias", titulo: "## Consequências", padrao: /^## Consequências\s*$/m },
];

const R = (id, titulo, gate, verificar) => ({ id, titulo, gate, verificar });

export const REGRAS = [
  R("A1", "nome do arquivo é NNNN-titulo-em-kebab-case.md", true, (c) => {
    const saida = [];
    for (const nome of readdirSync(c.dir)) {
      if (nome === "README.md" || nome === "TEMPLATE.md") continue;
      if (!/^\d{4}-[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(nome)) saida.push({ arquivo: nome });
    }
    return saida;
  }),
  R("A2", "primeira linha é `# ADR NNNN — Título`", true, (c) => {
    const saida = [];
    for (const { nome, texto } of c.adrs) {
      const numero = nome.slice(0, 4);
      const primeira = texto.split("\n")[0] ?? "";
      if (!primeira.startsWith(`# ADR ${numero} — `))
        saida.push({ arquivo: nome, detalhe: primeira.trim() });
    }
    return saida;
  }),
  R("A3", "cabeçalho tem Status e Data", true, (c) => {
    const saida = [];
    for (const { nome, texto } of c.adrs) {
      const falta = ["Status", "Data"].filter(
        (campo) => !new RegExp(`^- \\*\\*${campo}\\*\\*:`, "m").test(texto),
      );
      if (falta.length > 0) saida.push({ arquivo: nome, detalhe: `falta ${falta.join(", ")}` });
    }
    return saida;
  }),
  R("A4", "tem Contexto, Decisão e Consequências", true, (c) => {
    const saida = [];
    for (const { nome, texto } of c.adrs) {
      const falta = SECOES_OBRIGATORIAS.filter((s) => !s.padrao.test(texto)).map((s) => s.titulo);
      if (falta.length > 0) saida.push({ arquivo: nome, detalhe: `falta ${falta.join(", ")}` });
    }
    return saida;
  }),
  R("A5", "tem Alternativas consideradas", false, (c) => {
    const saida = [];
    for (const { nome, texto } of c.adrs) {
      if (!/^## Alternativas consideradas\s*$/m.test(texto)) saida.push({ arquivo: nome });
    }
    return saida;
  }),
  R("A6", "numeração sequencial, sem buraco e sem repetida", true, (c) => {
    const saida = [];
    const numeros = c.adrs.map(({ nome }) => Number(nome.slice(0, 4)));
    for (const [i, numero] of numeros.entries()) {
      if (numero !== i + 1)
        saida.push({
          arquivo: c.adrs[i].nome,
          detalhe: `esperado ${String(i + 1).padStart(4, "0")}`,
        });
    }
    return saida;
  }),
  R("A7", "README indexa todo ADR e todo link resolve", true, (c) => {
    const saida = [];
    if (!existsSync(c.readme))
      return [{ arquivo: "docs/adr/README.md", detalhe: "arquivo ausente" }];
    const indice = readFileSync(c.readme, "utf8");
    for (const { nome } of c.adrs) {
      if (!indice.includes(`](${nome})`))
        saida.push({ arquivo: "docs/adr/README.md", detalhe: `não indexa ${nome}` });
    }
    for (const [, alvo] of indice.matchAll(/\]\(([^)]+\.md)\)/g)) {
      if (!existsSync(join(c.dir, alvo)))
        saida.push({ arquivo: "docs/adr/README.md", detalhe: `link quebrado: ${alvo}` });
    }
    return saida;
  }),
];

export function analisarAdrs(raiz = ".") {
  const dir = join(raiz, "docs/adr");
  const readme = join(dir, "README.md");
  const nomes = existsSync(dir)
    ? readdirSync(dir)
        .filter((n) => /^\d{4}-.*\.md$/.test(n))
        .sort()
    : [];
  const adrs = nomes.map((nome) => ({ nome, texto: readFileSync(join(dir, nome), "utf8") }));
  const contexto = { raiz, dir, readme, adrs };
  return {
    dir,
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
  formatarRegras(resultado.regras, { titulo: "adr", exemplos: 5, ...opcoes });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await rodarCli({
    analisar: analisarAdrs,
    titulo: "adr",
    mensagemOk: "ok: todo ADR no formato e indexado.",
  });
}
