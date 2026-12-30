#!/usr/bin/env node
/**
 * A versão da raiz é a de todo mundo (#875).
 *
 * O `versao.mjs` propaga; este script confere. É o gate: um PR que mexe na
 * versão de um arquivo só — ou que esquece o `tauri.conf.json` — reprova aqui,
 * antes de virar release com número diferente do que o app instalado espera.
 *
 * Uso:
 *   node scripts/check-versao.mjs
 *   node scripts/check-versao.mjs --json
 */
import { pathToFileURL } from "node:url";
import { divergentes, lerVersao, RAIZ, versoesAtuais } from "./versao.mjs";

/**
 * O relatório: a versão que vale, o que cada arquivo declara e quem divergiu.
 *
 * Devolver dados (em vez de imprimir) é o que deixa o teste conferir sem
 * depender do repositório de verdade.
 */
export function conferir(raiz = RAIZ) {
  const esperada = lerVersao(raiz);
  const arquivos = versoesAtuais(raiz);
  const fora = divergentes(raiz, esperada);
  return { esperada, arquivos, fora };
}

export function formatar({ esperada, arquivos, fora }) {
  const linhas = [`versão da raiz: ${esperada}`, ""];
  const largura = Math.max(...arquivos.map(({ arquivo }) => arquivo.length));
  for (const { arquivo, versao } of arquivos) {
    const marca = versao === esperada ? "ok" : "DIVERGE";
    linhas.push(`  ${arquivo.padEnd(largura)}  ${(versao ?? "—").padEnd(10)} ${marca}`);
  }
  if (fora.length) {
    linhas.push(
      "",
      `${fora.length} arquivo(s) fora da versão da raiz. Rode \`npm run versao -- patch\` para propagar, ou acerte o número à mão.`,
    );
  }
  return linhas.join("\n");
}

function principal() {
  const resultado = conferir();
  if (process.argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify(resultado, null, 2)}\n`);
  } else {
    console.log(formatar(resultado));
  }
  if (resultado.fora.length) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
