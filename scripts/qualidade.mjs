#!/usr/bin/env node
/**
 * Relatório do Biome por regra — a rampa da #219.
 *
 * O Biome olha o repositório inteiro de uma vez e devolve milhares de
 * diagnósticos. Uma lista de milhares não é acionável; o que é acionável é
 * "esta regra tem 405 ocorrências, aquela tem 5". Este script roda o Biome,
 * agrupa por regra e escreve a tabela.
 *
 * Uso:
 *   node scripts/qualidade.mjs                      # roda o Biome e imprime
 *   node scripts/qualidade.mjs --saida qualidade.md # escreve em arquivo (resumo do CI)
 *   node scripts/qualidade.mjs --json relatorio.json --top 15   # lê um relatório já gerado
 *
 * Nunca falha por causa das violações: a rampa só torna uma regra bloqueante
 * quando ela chega a zero, e uma regra bloqueante é do ESLint (o gate), não
 * daqui. Falha (exit 1) só quando o Biome não roda.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const BIOME = join(RAIZ, "node_modules", ".bin", "biome");

/** Conta diagnósticos por regra. `location.path` vem como string quando existe. */
export function resumir(diagnosticos) {
  const porRegra = new Map();
  const arquivos = new Set();
  let erros = 0;
  let avisos = 0;

  for (const d of diagnosticos) {
    const regra = String(d.category ?? "sem-categoria");
    const atual = porRegra.get(regra) ?? { regra, erros: 0, avisos: 0, outros: 0, total: 0 };
    if (d.severity === "error") {
      atual.erros += 1;
      erros += 1;
    } else if (d.severity === "warning") {
      atual.avisos += 1;
      avisos += 1;
    } else {
      atual.outros += 1;
    }
    atual.total += 1;
    porRegra.set(regra, atual);
    if (typeof d.location?.path === "string") arquivos.add(d.location.path);
  }

  const regras = [...porRegra.values()].sort(
    (a, b) => b.total - a.total || a.regra.localeCompare(b.regra),
  );
  return { regras, erros, avisos, total: diagnosticos.length, arquivos: arquivos.size };
}

export function tabelaMarkdown(resumo, { top = 0 } = {}) {
  const regras = top > 0 ? resumo.regras.slice(0, top) : resumo.regras;
  const linhas = [
    `${resumo.total} diagnósticos em ${resumo.arquivos} arquivos — ${resumo.erros} erro(s), ${resumo.avisos} aviso(s)`,
    "",
    "| regra | erros | avisos | info | total |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const r of regras) {
    linhas.push(`| \`${r.regra}\` | ${r.erros} | ${r.avisos} | ${r.outros} | ${r.total} |`);
  }
  if (top > 0 && resumo.regras.length > top) {
    linhas.push("", `_mais ${resumo.regras.length - top} regra(s) fora da tabela_`);
  }
  return `${linhas.join("\n")}\n`;
}

function rodarBiome() {
  const r = spawnSync(BIOME, ["check", ".", "--reporter=json"], {
    cwd: RAIZ,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (!r.stdout) {
    console.error("o Biome não produziu relatório:");
    console.error(r.stderr || r.error?.message || `saída vazia (código ${r.status})`);
    process.exit(1);
  }
  return JSON.parse(r.stdout);
}

function main() {
  const argv = process.argv.slice(2);
  const arg = (nome, padrao = null) => {
    const i = argv.indexOf(`--${nome}`);
    return i >= 0 ? argv[i + 1] : padrao;
  };

  const entrada = arg("json");
  const relatorio = entrada ? JSON.parse(readFileSync(entrada, "utf8")) : rodarBiome();
  const resumo = resumir(relatorio.diagnostics ?? []);
  const top = Number(arg("top", "0"));
  const texto = tabelaMarkdown(resumo, { top: Number.isFinite(top) ? top : 0 });

  const saida = arg("saida");
  if (saida) {
    writeFileSync(saida, texto);
    console.log(`relatório escrito em ${saida}`);
  }
  process.stdout.write(texto);
}

if (process.argv[1]?.endsWith("qualidade.mjs")) main();
