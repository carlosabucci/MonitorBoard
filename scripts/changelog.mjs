#!/usr/bin/env node
/**
 * Gera as notas de uma versão a partir do histórico de squash merges.
 *
 * O repositório entra na `main` por squash, e o título do squash é
 * `emoji tipo(escopo): descrição (#n)` — então o histórico já é a lista de
 * mudanças, com o número do PR. Este script só agrupa e formata.
 *
 * Uso:
 *   node scripts/changelog.mjs --versao 1.1.0            # desde a última tag
 *   node scripts/changelog.mjs --versao 1.1.0 --desde v1.0.1 --saida notas.md
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const SECOES = [
  { chave: "feat", titulo: "Novidades" },
  { chave: "fix", titulo: "Correções" },
  { chave: "perf", titulo: "Desempenho" },
  { chave: "refactor", titulo: "Refatoração" },
  { chave: "test", titulo: "Testes" },
  { chave: "docs", titulo: "Documentação" },
  { chave: "chore", titulo: "Manutenção" },
  { chave: "ci", titulo: "CI" },
  { chave: "build", titulo: "Build" },
  { chave: "style", titulo: "Estilo" },
  // Dependabot entra por último e em seção própria: é manutenção automática, e
  // misturada com "Manutenção" esconde o que foi mudança de produto (#189).
  { chave: "deps", titulo: "Dependências" },
];

/** `✨ feat(app): erros tipados (#358)` → `{ tipo: "feat", texto, pr }` */
export function lerTitulo(titulo) {
  const semEmoji = titulo.replace(/^[^\p{L}\p{N}(]+/u, "").trim();
  const m = semEmoji.match(/^(\w+)(?:\(([^)]*)\))?!?:\s*(.+)$/u);
  if (!m) return null;
  const [, tipo, escopo, resto] = m;
  const pr = resto.match(/\(#(\d+)\)\s*$/)?.[1] ?? null;
  const texto = resto.replace(/\s*\(#\d+\)\s*$/, "").trim();
  return { tipo: tipo.toLowerCase(), escopo: escopo || null, texto, pr };
}

/** Uma linha por seção, ignorando o que não é mudança de produto. */
export function agrupar(titulos) {
  const grupos = new Map();
  const ignorados = [];
  for (const titulo of titulos) {
    const item = lerTitulo(titulo);
    if (!item) { ignorados.push(titulo); continue; }
    // `chore(deps)`, `build(deps)` e afins são Dependabot, não mudança de produto.
    // Dependabot usa `deps` e `deps-dev`: os dois são manutenção automática (#736).
    const tipo = item.escopo?.startsWith("deps") ? "deps" : item.tipo;
    if (!SECOES.some((s) => s.chave === tipo)) { ignorados.push(titulo); continue; }
    item.tipo = tipo;
    if (!grupos.has(item.tipo)) grupos.set(item.tipo, []);
    grupos.get(item.tipo).push(item);
  }
  return { grupos, ignorados };
}

export function formatar({ versao, data, titulos }) {
  const { grupos, ignorados } = agrupar(titulos);
  const linhas = [`## ${versao} — ${data}`, ""];
  for (const secao of SECOES) {
    const itens = grupos.get(secao.chave);
    if (!itens?.length) continue;
    linhas.push(`### ${secao.titulo}`, "");
    for (const i of itens) {
      const escopo = i.escopo ? `**${i.escopo}:** ` : "";
      const pr = i.pr ? ` ([#${i.pr}](https://github.com/carlosabucci/MonitorBoard/pull/${i.pr}))` : "";
      linhas.push(`- ${escopo}${i.texto}${pr}`);
    }
    linhas.push("");
  }
  if (ignorados.length) linhas.push(`<!-- ${ignorados.length} commit(s) fora do padrão foram omitidos -->`, "");
  return linhas.join("\n").trimEnd() + "\n";
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

function ultimaTag() {
  try {
    // Sem tags, o git escreve "No names found" no stderr: aqui é caso esperado, não erro.
    return execFileSync("git", ["describe", "--tags", "--abbrev=0"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch { return null; }
}

/** Ref que existe de verdade: `git describe` num clone raso pode devolver nada. */
function refExiste(ref) {
  try { execFileSync("git", ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], { stdio: "ignore" }); return true; }
  catch { return false; }
}

function main() {
  const argv = process.argv.slice(2);
  const arg = (nome, padrao = null) => {
    const i = argv.indexOf(`--${nome}`);
    return i >= 0 ? argv[i + 1] : padrao;
  };
  const versao = arg("versao");
  if (!versao) { console.error("faltou --versao (ex.: --versao 1.1.0)"); process.exit(1); }
  const desde = arg("desde") ?? ultimaTag();
  if (desde && !refExiste(desde)) {
    console.error(`a ref "${desde}" não existe neste clone (clone raso? rode git fetch --tags --unshallow)`);
    process.exit(1);
  }
  const intervalo = desde ? `${desde}..HEAD` : "HEAD";
  const data = arg("data") ?? new Date().toISOString().slice(0, 10);

  const titulos = git(["log", intervalo, "--no-merges", "--pretty=%s"])
    .split("\n").map((l) => l.trim()).filter(Boolean);

  const texto = formatar({ versao, data, titulos });
  const saida = arg("saida");
  if (saida) { writeFileSync(saida, texto); console.log(`notas escritas em ${saida} (${titulos.length} commits)`); }
  else process.stdout.write(texto);
}

if (process.argv[1]?.endsWith("changelog.mjs")) main();
