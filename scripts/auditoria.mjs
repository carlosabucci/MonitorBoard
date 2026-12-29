#!/usr/bin/env node
/**
 * Auditoria de dependências separada por onde a dependência roda (#214).
 *
 * `npm audit` mistura runtime com ferramenta de build. A diferença importa:
 * vulnerabilidade em dependência de produção é risco de quem usa o app;
 * vulnerabilidade em dependência de desenvolvimento é risco de supply chain no
 * CI (o pacote roda com o código e o ambiente do job). Somar as duas num
 * número só esconde as duas.
 *
 * Uso:
 *   node scripts/auditoria.mjs                     # roda e imprime
 *   node scripts/auditoria.mjs --saida auditoria.md
 *   node scripts/auditoria.mjs --json pasta.json   # reaproveita um dump {pkg: {todos, producao}}
 *
 * Sai com 0 quando o relatório sai; com 1 quando o `npm audit` não roda (aí não
 * há número, e um relatório vazio mentiria). A exceção com prazo é registrada
 * no CONTRIBUTING, não aqui.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const PACOTES = [
  { nome: "app (apps/desktop)", pasta: "apps/desktop" },
  { nome: "API (server/nest-api)", pasta: "server/nest-api" },
];
const GRAVIDADES = ["critical", "high", "moderate", "low"];

const zero = () => ({ critical: 0, high: 0, moderate: 0, low: 0, total: 0 });

/** Contagens por gravidade a partir do bloco `metadata.vulnerabilities` do npm. */
export function contar(auditoria) {
  const v = auditoria?.metadata?.vulnerabilities ?? {};
  const contagem = zero();
  for (const g of GRAVIDADES) contagem[g] = Number(v[g] ?? 0);
  contagem.total = GRAVIDADES.reduce((soma, g) => soma + contagem[g], 0);
  return contagem;
}

/**
 * O que sobra quando se tira a dependência de produção: a ferramenta do CI.
 * Não trava em zero de propósito: número negativo significa que os dois
 * relatórios do npm não conversam (produção maior que o total), e esconder
 * isso atrás de um `Math.max(0)` esconde a inconsistência em vez de mostrá-la.
 */
export function somenteDesenvolvimento(todos, producao) {
  const contagem = zero();
  for (const g of GRAVIDADES) contagem[g] = todos[g] - producao[g];
  contagem.total = GRAVIDADES.reduce((soma, g) => soma + contagem[g], 0);
  return contagem;
}

/** Pacotes cujo relatório não fecha: produção maior que o total. */
export function inconsistencias(relatorio) {
  return relatorio
    .filter(({ todos, producao }) => GRAVIDADES.some((g) => producao[g] > todos[g]))
    .map(({ nome }) => nome);
}

/** Avisos altos ou críticos, com o título e se existe correção. */
export function avisosGraves(auditoria) {
  const vulnerabilidades = auditoria?.vulnerabilities ?? {};
  const graves = [];
  for (const [nome, v] of Object.entries(vulnerabilidades)) {
    if (v.severity !== "critical" && v.severity !== "high") continue;
    const titulo = Array.isArray(v.via)
      ? v.via.filter((x) => typeof x === "object").map((x) => x.title)[0]
      : undefined;
    graves.push({
      pacote: nome,
      gravidade: v.severity,
      titulo: titulo ?? "sem título no relatório",
      correcao:
        v.fixAvailable === true ? "sim" : v.fixAvailable === false ? "não" : "fora da faixa",
    });
  }
  return graves.sort((a, b) => a.pacote.localeCompare(b.pacote));
}

function rodarAuditoria(pasta, omitirDev) {
  const args = ["audit", "--json"];
  if (omitirDev) args.push("--omit=dev");
  const r = spawnSync("npm", args, {
    cwd: join(RAIZ, pasta),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (!r.stdout) {
    console.error(`npm audit falhou em ${pasta}: ${r.stderr || r.error?.message || "saída vazia"}`);
    process.exit(1);
  }
  return JSON.parse(r.stdout);
}

export function tabelaMarkdown(relatorio) {
  const linhas = [
    "| pacote | onde roda | crítico | alto | moderado | baixo | total |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const { nome, todos, producao } of relatorio) {
    const dev = somenteDesenvolvimento(todos, producao);
    const linha = (onde, c) =>
      `| ${nome} | ${onde} | ${c.critical} | ${c.high} | ${c.moderate} | ${c.low} | ${c.total} |`;
    linhas.push(linha("produção", producao));
    linhas.push(linha("desenvolvimento", dev));
  }

  const naoFecham = inconsistencias(relatorio);
  if (naoFecham.length) {
    linhas.push(
      "",
      `**Relatório inconsistente**: produção maior que o total em ${naoFecham.join(", ")}. Os números negativos acima são a diferença, não zero.`,
    );
  }

  const graves = relatorio.flatMap(({ nome, graves: g }) => g.map((x) => ({ ...x, nome })));
  if (graves.length) {
    linhas.push(
      "",
      "| pacote | dependência | gravidade | correção | aviso |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const g of graves) {
      linhas.push(`| ${g.nome} | \`${g.pacote}\` | ${g.gravidade} | ${g.correcao} | ${g.titulo} |`);
    }
  }
  return `${linhas.join("\n")}\n`;
}

function main() {
  const argv = process.argv.slice(2);
  const arg = (nome) => {
    const i = argv.indexOf(`--${nome}`);
    return i >= 0 ? argv[i + 1] : null;
  };

  const entrada = arg("json");
  const relatorio = entrada
    ? JSON.parse(readFileSync(entrada, "utf8"))
    : PACOTES.map(({ nome, pasta }) => {
        const todosJson = rodarAuditoria(pasta, false);
        const producaoJson = rodarAuditoria(pasta, true);
        return {
          nome,
          todos: contar(todosJson),
          producao: contar(producaoJson),
          graves: [...avisosGraves(producaoJson), ...avisosGraves(todosJson)].filter(
            (g, i, arr) =>
              arr.findIndex((x) => x.pacote === g.pacote && x.gravidade === g.gravidade) === i,
          ),
        };
      });

  const texto = tabelaMarkdown(relatorio);
  const saida = arg("saida");
  if (saida) {
    writeFileSync(saida, texto);
    console.log(`auditoria escrita em ${saida}`);
  }
  process.stdout.write(texto);
}

if (process.argv[1]?.endsWith("auditoria.mjs")) main();
