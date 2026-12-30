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
import { readFileSync } from "node:fs";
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
 * Quantos erros e avisos o Biome disse ter encontrado.
 *
 * O resumo em texto do Biome não é estável entre versões, mas estas duas linhas
 * (`Found N errors.` / `Found N warnings.`) são o que ele imprime quando há
 * problema. É o que separa "não há problema" de "não deu para ler a saída".
 */
export function contagemBiome(saida) {
  const texto = String(saida);
  return {
    erros: Number(texto.match(/Found (\d+) errors?\./u)?.[1] ?? 0),
    avisos: Number(texto.match(/Found (\d+) warnings?\./u)?.[1] ?? 0),
  };
}

/**
 * O Biome acusou problema nesta passada? (#780)
 *
 * Serve para não confundir duas situações opostas: saída limpa (nenhuma regra
 * em diagnóstico porque não há diagnóstico) e parser que não reconheceu o
 * cabeçalho (nenhuma regra lida com milhares de erros na tela).
 */
export function biomeIndicaProblemas(saida) {
  const { erros, avisos } = contagemBiome(saida);
  return erros > 0 || avisos > 0;
}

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

  const { erros, avisos } = contagemBiome(saida);
  if (erros > 0 || avisos > 0) {
    return `${erros} erro(s), ${avisos} aviso(s)`;
  }

  if (/No fixes applied|Checked \d+ files?/u.test(saida)) return "sem problemas";
  return null;
}

/**
 * As regras que o Biome acusou nesta passada.
 *
 * A saída em texto traz o nome da regra em cada diagnóstico
 * (`lint/correctness/noUnusedVariables`). É o que basta para saber quais
 * apareceram — e, por diferença com as que a configuração nomeia, quais estão
 * em zero (#735).
 */
export function regrasComDiagnostico(saida) {
  const achadas = new Set();
  // Duas formas aparecem na saída do Biome: `lint/grupo/regra` (padrão) e
  // `grupo/regra` (relatório por regra). As duas viram `lint/grupo/regra`.
  for (const m of String(saida).matchAll(/(?:lint\/)?([a-z0-9]+)\/([A-Za-z]+)/gu)) {
    const [, grupo, regra] = m;
    // `src/app.tsx` também casa com `[a-z]+/[A-Za-z]+`? Não: exige barra entre
    // letras, e caminho tem ponto. Ainda assim, só entram grupos conhecidos.
    if (!["correctness", "suspicious", "complexity", "a11y", "style", "nursery", "performance", "security"].includes(grupo)) continue;
    achadas.add(`lint/${grupo}/${regra}`);
  }
  return achadas;
}

/** As regras que o `biome.json` nomeia uma a uma (o preset não entra na conta). */
export function regrasNomeadasNaConfig(lerArquivo = (caminho) => readFileSync(caminho, "utf8")) {
  const bruto = JSON.parse(lerArquivo(join(RAIZ, "biome.json")));
  const grupos = bruto?.linter?.rules ?? {};
  const nomes = [];
  for (const [grupo, regras] of Object.entries(grupos)) {
    if (grupo === "preset" || typeof regras !== "object") continue;
    for (const [regra, valor] of Object.entries(regras)) {
      if (valor === "off" || valor === "none") continue;
      nomes.push(`lint/${grupo}/${regra}`);
    }
  }
  return nomes;
}

/**
 * A rampa da #219, em uma linha: quais regras nomeadas estão em zero.
 *
 * Regra em zero é a que pode virar bloqueante — e hoje o `npm run lint` só
 * mandava olhar o `npm run qualidade`, sem dizer quais são (#735).
 */
export function resumoDaRampa(nomeadas, comDiagnostico, biomeComProblemas = false) {
  const emZero = nomeadas.filter((r) => !comDiagnostico.has(r));
  const total = nomeadas.length;
  if (total === 0) return null;
  // Nenhuma regra lida + Biome acusando problema = o parser não entendeu a
  // saída. Anunciar "N de N em zero" aqui seria o falso positivo que promove
  // uma regra a gate justamente quando a leitura falhou (#780).
  if (comDiagnostico.size === 0 && biomeComProblemas) {
    return "Rampa (#219): não deu para ler as regras do Biome — parser desatualizado?";
  }
  if (emZero.length === 0) {
    return `Rampa (#219): 0 de ${total} regra(s) nomeada(s) em zero — nenhuma pode virar gate ainda.`;
  }
  const lista = emZero.map((r) => r.replace(/^lint\//u, "")).join(", ");
  return `Rampa (#219): ${emZero.length} de ${total} regra(s) nomeada(s) em zero — ${lista}.`;
}

/**
 * A linha da rampa a partir da saída crua do Biome (#780).
 *
 * "Não disse que está limpo" cobre os dois jeitos de não dar para confiar na
 * rampa: Biome com problema (cabeçalho que o parser não reconheceu) e Biome
 * cuja saída não trouxe nem resumo (comando que nem rodou). Só "sem problemas"
 * libera a contagem — o erro caro é anunciar "tudo em zero", não o contrário.
 */
export function rampaDaSaida(saidaBiome, nomeadas = regrasNomeadasNaConfig()) {
  return resumoDaRampa(nomeadas, regrasComDiagnostico(saidaBiome), lerResumo(saidaBiome) !== "sem problemas");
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
  const biome = resultados.find((r) => r.nome.startsWith("repo"));
  const rampa = biome ? rampaDaSaida(biome.saida) : null;
  if (rampa) console.log(rampa);
  console.log("Detalhe por regra: `npm run qualidade`.");

  process.exit(reprovou ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
