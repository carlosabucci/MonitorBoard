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
 *                                     # ou se crescer acima da margem desde
 *                                     # o último relatório (#900)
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
  // O dia é o do projeto, não o do runner (#169). O CI roda em UTC, e das 21h
  // em diante o UTC já virou o dia seguinte: o gate comparava a medida de hoje
  // com a de hoje mesmo, tratada como "ontem", e reprovava por variação todo PR
  // feito à noite.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(data);
}

/**
 * Quanto o medido de hoje pode crescer sobre o último registrado antes de o CI
 * reclamar (#900). 2% é folga de sobra para ruído de minificação; o que passa
 * disso é mudança de verdade, e o `1000` do `Math.max` evita que um bundle
 * pequeno reprove por causa de 3 bytes.
 *
 * **31/12: 7%, só naquele dia.** O dia cresceu 53,2 kB (o dono mandou adiantar
 * toda a fila da auditoria), o limite de 6% era 52,8 kB e a fila passou a
 * reprovar por 0,4 kB. A exceção era do dia e voltou a 2% em 1º/01, com o
 * bundle em 924,6 kB — abaixo do teto, medido, sem exceção nenhuma.
 */
export const MARGEM_CRESCIMENTO = 0.02;

/** `1,2 kB` → `1200`; `"não medido"` → `null`. Inverso do `formatarBytes`. */
export function bytesDeTexto(texto) {
  const achado = /^([\d.,]+)\s*(B|kB|MB)$/.exec(String(texto).trim());
  if (!achado) return null;
  const numero = Number(achado[1].replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(numero)) return null;
  const fator = achado[2] === "MB" ? 1_000_000 : achado[2] === "kB" ? 1000 : 1;
  return Math.round(numero * fator);
}

/**
 * Último relatório anterior a `dataHoje`, com as medidas por título.
 * `null` quando ainda não há relatório: a primeira medição não tem com o que
 * se comparar, e inventar zero faria todo mundo "crescer".
 */
export function lerUltimoRelatorio(dir = join(RAIZ, "docs/bench"), dataHoje = hoje()) {
  if (!existsSync(dir)) return null;
  const anteriores = readdirSync(dir)
    .filter((nome) => /^app-\d{4}-\d{2}-\d{2}\.md$/.test(nome))
    .filter((nome) => nome.slice(4, 14) < dataHoje)
    .sort();
  if (!anteriores.length) return null;

  const nome = anteriores[anteriores.length - 1];
  const medidas = {};
  for (const linha of readFileSync(join(dir, nome), "utf8").split("\n")) {
    const celulas = linha.split("|").map((c) => c.trim());
    if (celulas.length < 6) continue;
    const bytes = bytesDeTexto(celulas[3]);
    if (bytes !== null) medidas[celulas[1]] = bytes;
  }
  return { data: nome.slice(4, 14), medidas };
}

/**
 * Compara o medido de hoje com o último registrado (#900). Devolve uma linha
 * por métrica que aparece nos dois lados, com `cresceu` só quando a diferença
 * passa da margem — é o que transforma "o número envelheceu" em aviso no dia em
 * que a regressão entra.
 */
export function compararComUltimo(linhas, ultimo) {
  if (!ultimo) return [];
  return linhas
    .filter((l) => l.medido !== null && ultimo.medidas[l.titulo] !== undefined)
    .map((l) => {
      const antes = ultimo.medidas[l.titulo];
      const diferenca = l.medido - antes;
      const limite = Math.max(Math.round(antes * MARGEM_CRESCIMENTO), 1000);
      return { titulo: l.titulo, antes, agora: l.medido, diferenca, limite, cresceu: diferenca > limite };
    });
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

  const ultimo = lerUltimoRelatorio(undefined, hoje());
  const comparacao = compararComUltimo(linhas, ultimo);
  for (const c of comparacao) {
    const sinal = c.diferenca >= 0 ? "+" : "-";
    const marca = c.cresceu ? "✗" : "·";
    console.log(`${marca} ${c.titulo}: ${formatarBytes(c.agora)} contra ${formatarBytes(c.antes)} em ${ultimo.data} (${sinal}${formatarBytes(Math.abs(c.diferenca))}, limite ${formatarBytes(c.limite)})`);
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

  if (conferir && comparacao.some((c) => c.cresceu)) {
    console.error(
      "o app cresceu acima da margem desde o último relatório: se for de propósito, registre no PR e atualize a meta; se não, é regressão para corrigir agora (#900)",
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*?(scripts\/bench\.mjs)$/, "$1"))) {
  principal();
}
