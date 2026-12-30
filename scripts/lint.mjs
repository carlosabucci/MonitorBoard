#!/usr/bin/env node
/**
 * `npm run lint` de verdade: as três ferramentas numa passada (#219).
 *
 * Hoje o repositório tem três lints com papéis diferentes, e até agora cada um
 * só rodava por conta própria: quem lembrava do Biome rodava o Biome, quem
 * lembrava do ESLint da API rodava o ESLint da API. Este script roda os três e
 * diz, no fim, o que é gate e o que é relatório:
 *
 *   app  (ESLint, `--max-warnings=0`)  → gate: reprova
 *   api  (ESLint, sem `--fix`)         → relatório: 500+ avisos de tipo hoje
 *   repo (Biome, `biome check .`)      → relatório: a rampa da #219
 *
 * Gate é o que está zerado. O resto é relatório, com o número na tela — um
 * relatório que ninguém vê é a mesma coisa que nada.
 */
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Cada etapa diz onde roda, o que roda e se reprova. */
export const ETAPAS = [
  { nome: "app (ESLint)", pasta: "apps/desktop", comando: ["npx", "eslint", ".", "--max-warnings=0"], gate: true },
  { nome: "api (ESLint, sem --fix)", pasta: "server/nest-api", comando: ["npm", "run", "lint:ci"], gate: false },
  { nome: "repo (Biome)", pasta: ".", comando: ["npx", "biome", "check", "."], gate: false },
];

/**
 * O resumo de cada ferramenta, numa linha.
 *
 * ESLint: `✖ 513 problems (471 errors, 42 warnings)`.
 * Biome:  `Found 1764 errors.` / `Found 1529 warnings.` — e, quando não há
 * nada, nenhuma dessas linhas aparece. Contar só o "Checked N files" dava
 * "sem problemas" com 1764 erros na tela, que é o oposto do útil.
 */
export function lerResumo(saida) {
  const problemas = saida.match(/✖\s+(\d+)\s+problems?\s+\(([^)]+)\)/u);
  if (problemas) return `${problemas[1]} problema(s) (${problemas[2]})`;

  const erros = Number(saida.match(/Found (\d+) errors?\./u)?.[1] ?? 0);
  const avisos = Number(saida.match(/Found (\d+) warnings?\./u)?.[1] ?? 0);
  if (erros > 0 || avisos > 0) {
    return `${erros} erro(s), ${avisos} aviso(s)`;
  }

  if (/No fixes applied|Checked \d+ files?/u.test(saida)) return "sem problemas";
  return null;
}

function rodar(etapa) {
  const [bin, ...args] = etapa.comando;
  const resultado = spawnSync(bin, args, { cwd: join(RAIZ, etapa.pasta), encoding: "utf8" });
  const saida = `${resultado.stdout ?? ""}${resultado.stderr ?? ""}`;
  return { ...etapa, codigo: resultado.status ?? 1, resumo: lerResumo(saida), saida };
}

function main() {
  const resultados = ETAPAS.map(rodar);
  let reprovou = false;

  console.log("");
  for (const r of resultados) {
    const estado = r.codigo === 0 ? "ok" : r.gate ? "REPROVOU" : "relatório";
    console.log(`${r.nome.padEnd(26)} ${estado.padEnd(10)} ${r.resumo ?? ""}`);
    if (r.codigo !== 0 && r.gate) reprovou = true;
  }
  console.log("");
  console.log("Gate: app (ESLint). Relatório: api e Biome — a rampa da #219 só bloqueia regra zerada.");
  console.log("Detalhe por regra: `npm run qualidade`.");

  process.exit(reprovou ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
