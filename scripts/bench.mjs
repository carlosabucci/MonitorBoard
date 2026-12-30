#!/usr/bin/env node
/**
 * Medição das metas de `docs/requisitos.json` (#831).
 *
 * Mede o que dá para medir sem serviço no ar — hoje, o tamanho do que o build
 * do app produz. Tempo de resposta e memória da API dependem do harness do k6
 * (#832) e do banco de verdade (#842); enquanto não existem, o relatório diz
 * "não medido" em vez de inventar número.
 *
 * Uso:
 *   node scripts/bench.mjs            # mede e escreve docs/bench/app-<data>.md
 *   node scripts/bench.mjs --check    # mede e sai 1 se estourar a meta
 *   node scripts/bench.mjs --sem-relatorio
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(RAIZ, "apps/web/dist/assets");
const REQUISITOS = join(RAIZ, "docs/requisitos.json");

/** `1234` → `1,2 kB`. Sempre base 1000: é o número que o vite imprime. */
export function formatarBytes(bytes) {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1).replace(".", ",")} kB`;
  return `${(bytes / 1_000_000).toFixed(2).replace(".", ",")} MB`;
}

/** Data em UTC, `2026-12-30`. */
export function hoje(data = new Date()) {
  return data.toISOString().slice(0, 10);
}

/**
 * Mede o `dist` do app. `null` quando o build não existe: ausência de build não
 * é zero byte, e tratar como zero esconderia a falta de medição.
 */
export function medirApp(dist = DIST) {
  if (!existsSync(dist)) return null;
  const arquivos = readdirSync(dist);
  const somar = (extensao) =>
    arquivos
      .filter((nome) => nome.endsWith(extensao))
      .reduce((total, nome) => total + statSync(join(dist, nome)).size, 0);
  const js = arquivos.filter((nome) => nome.endsWith(".js"));
  const maior = js.reduce((max, nome) => Math.max(max, statSync(join(dist, nome)).size), 0);

  return { "bundle-js": somar(".js"), "bundle-css": somar(".css"), "maior-chunk": maior };
}

/**
 * Compara o medido com a meta. Devolve uma linha por métrica do grupo `app`,
 * com `estourou` só quando existe medida **e** ela passa da meta.
 */
export function avaliar(requisitos, medido) {
  return requisitos.app.map((item) => {
    const valor = medido ? medido[item.chave] : null;
    return {
      chave: item.chave,
      titulo: item.titulo,
      meta: item.meta,
      unidade: item.unidade,
      medido: valor ?? null,
      estourou: valor !== null && valor !== undefined && valor > item.meta,
    };
  });
}

function relatorio(linhas, data) {
  const corpo = linhas
    .map((l) => {
      const valor = l.medido === null ? "não medido" : formatarBytes(l.medido);
      const estado = l.medido === null ? "—" : l.estourou ? "**estourou**" : "ok";
      return `| ${l.titulo} | ${formatarBytes(l.meta)} | ${valor} | ${estado} |`;
    })
    .join("\n");

  return `# Metas do app — ${data}

Gerado por \`node scripts/bench.mjs\`. Não edite à mão.

| Métrica | Meta | Medido | Estado |
| --- | --- | --- | --- |
${corpo}

As metas da API e de execução do app não são medidas aqui: dependem do k6 (#832)
e do build do Tauri. Ver \`docs/requisitos.md\`.
`;
}

function principal() {
  const argumentos = process.argv.slice(2);
  const conferir = argumentos.includes("--check");
  const semRelatorio = argumentos.includes("--sem-relatorio");

  const requisitos = JSON.parse(readFileSync(REQUISITOS, "utf8"));
  const medido = medirApp();
  const linhas = avaliar(requisitos, medido);

  for (const l of linhas) {
    const valor = l.medido === null ? "não medido" : formatarBytes(l.medido);
    const marca = l.medido === null ? "·" : l.estourou ? "✗" : "✓";
    console.log(`${marca} ${l.titulo}: ${valor} (meta ${formatarBytes(l.meta)})`);
  }

  if (!semRelatorio) {
    const data = hoje();
    mkdirSync(join(RAIZ, "docs/bench"), { recursive: true });
    const destino = join(RAIZ, `docs/bench/app-${data}.md`);
    writeFileSync(destino, relatorio(linhas, data));
    console.log(`relatório: docs/bench/app-${data}.md`);
  }

  if (!medido) {
    console.log("sem apps/web/dist: rode `npm --prefix apps/web run build` antes de medir");
    if (conferir) process.exitCode = 1;
    return;
  }

  if (conferir && linhas.some((l) => l.estourou)) {
    console.error("meta estourada: veja docs/requisitos.md");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*?(scripts\/bench\.mjs)$/, "$1"))) {
  principal();
}
