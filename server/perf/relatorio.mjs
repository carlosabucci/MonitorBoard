#!/usr/bin/env node
/**
 * Vira o resultado do k6 em relatório versionado (#167).
 *
 * Uso:
 *   k6 run --summary-export /tmp/k6.json --out csv=/tmp/k6.csv server/perf/k6/relatorios.js
 *   node server/perf/relatorio.mjs /tmp/k6.json --csv /tmp/k6.csv
 *
 * Escreve `docs/bench/reports-<data>.md`. Sem arquivo de entrada, o script
 * escreve o relatório com os números marcados como **pendente** — é o estado
 * honesto enquanto o cenário não rodou num ambiente com banco semeado, e é
 * melhor do que número inventado.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DESTINO = join(RAIZ, "docs", "bench");
const P95_MS = 250;

/** Data do projeto, em São Paulo: o dia do relatório não é o do runner. */
function hoje() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function argumento(nome) {
  const i = process.argv.indexOf(nome);
  return i === -1 ? undefined : process.argv[i + 1];
}

/** Métrica do summary do k6 por nome, com a tag da rota quando existir. */
function metrica(summary, nome, rota) {
  const chaves = Object.keys(summary.metrics ?? {});
  const chave = rota ? chaves.find((c) => c.startsWith(nome) && c.includes(`rota:${rota}`)) : chaves.find((c) => c === nome);
  return chave ? summary.metrics[chave] : undefined;
}

function ms(valor) {
  return typeof valor === "number" ? `${valor.toFixed(0)} ms` : "—";
}

function linhaDaRota(summary, rota, titulo) {
  const duracao = metrica(summary, "http_req_duration", rota);
  const falhas = metrica(summary, "http_req_failed", rota);
  const p95 = duracao?.["p(95)"];
  const p99 = duracao?.["p(99)"];
  const erro = falhas?.rate;
  const estado = p95 === undefined ? "pendente" : p95 <= P95_MS ? "ok" : "**estourou**";
  return `| ${titulo} | ${ms(p95)} | ${ms(p99)} | ${erro === undefined ? "—" : `${(erro * 100).toFixed(2)}%`} | ${P95_MS} ms | ${estado} |`;
}

/**
 * p95 por minuto, a partir do CSV do k6 (`metric_name,timestamp,metric_value,tags`).
 * É o "ao longo do tempo" da issue: o summary sozinho só dá o agregado da janela.
 */
function p95PorMinuto(csv, rota) {
  const porMinuto = new Map();
  for (const linha of readFileSync(csv, "utf8").split("\n").slice(1)) {
    if (!linha.trim()) continue;
    const campos = linha.split(",");
    if (campos[0] !== "http_req_duration") continue;
    if (rota && !linha.includes(`rota:${rota}`)) continue;
    const segundo = Number(campos[1]);
    const valor = Number(campos[2]);
    if (!Number.isFinite(segundo) || !Number.isFinite(valor)) continue;
    const minuto = Math.floor(segundo / 60);
    if (!porMinuto.has(minuto)) porMinuto.set(minuto, []);
    porMinuto.get(minuto).push(valor);
  }
  return [...porMinuto.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([minuto, valores]) => {
      const ordenado = valores.slice().sort((a, b) => a - b);
      const p95 = ordenado[Math.min(ordenado.length - 1, Math.floor(ordenado.length * 0.95))];
      return { minuto, p95 };
    });
}

function escrever(summary, csv) {
  const data = hoje();
  const commit = process.env.GITHUB_SHA?.slice(0, 7) ?? "local";
  const rodou = Boolean(summary);

  const rotas = rodou
    ? [linhaDaRota(summary, "relatorios", "`GET /reports` (100 VUs)"), linhaDaRota(summary, "tarefas", "`GET /tasks` (10 VUs, durante)")].join("\n")
    : [
        "| `GET /reports` (100 VUs) | — | — | — | 250 ms | pendente |",
        "| `GET /tasks` (10 VUs, durante) | — | — | — | 250 ms | pendente |",
      ].join("\n");

  const serie = rodou && csv && existsSync(csv) ? p95PorMinuto(csv, "relatorios") : [];
  const tabelaDaSerie = serie.length
    ? ["| Minuto | p95 de `/reports` |", "| --- | --- |", ...serie.map((p) => `| ${p.minuto} | ${ms(p.p95)} |`)].join("\n")
    : "_Sem série temporal: rode com `--out csv=<arquivo>` e passe `--csv` aqui para o p95 por minuto._";

  const estado = rodou
    ? "Este relatório foi gerado a partir de um run de verdade do k6."
    : "**Os números deste relatório estão pendentes.** O cenário está pronto e documentado; falta rodar num ambiente com banco semeado (`npm run ambiente` + `npm run perf:seed`). Nada aqui é estimativa.";

  const texto = `# Carga em \`/reports\` — ${data}

${estado}

Gerado por \`server/perf/relatorio.mjs\`. Não edite à mão: rode o cenário e regenere.

## Cenário

- \`server/perf/k6/relatorios.js\`: 100 usuários simultâneos em \`GET /reports\` por cinco minutos, com 10 usuários em \`GET /tasks\` ao mesmo tempo para medir o efeito colateral.
- Dataset: \`npm run perf:seed\` (10 mil tarefas, 5 mil lançamentos, um ano de atividade, semente fixa).
- Limites: p95 de 250 ms e erro abaixo de 1% (\`docs/requisitos.json\`, chave \`api-erro\`), com p99 de 1 s como guarda de cauda.
- Commit medido: \`${commit}\`.

## Resultado

| Rota | p95 | p99 | Erro | Meta (p95) | Estado |
| --- | --- | --- | --- | --- | --- |
${rotas}

## p95 ao longo do tempo

${tabelaDaSerie}

## Como reproduzir

\`\`\`bash
npm run ambiente
npm --prefix server/nest-api run prisma:seed
npm run perf:seed
THROTTLE_LIMIT=100000 THROTTLE_TTL=1000 npm --prefix server/nest-api run start:dev

k6 run --summary-export /tmp/k6.json --out csv=/tmp/k6.csv server/perf/k6/relatorios.js
node server/perf/relatorio.mjs /tmp/k6.json --csv /tmp/k6.csv
\`\`\`

O cenário recusa host que não seja local (a não ser com \`PERF_PERMITIR_REMOTO=1\`, para
ambiente descartável e autorizado). **Produção não é alvo, em nenhuma hipótese.**
`;

  writeFileSync(join(DESTINO, `reports-${data}.md`), texto);
  return join(DESTINO, `reports-${data}.md`);
}

const entrada = argumento("--summary") ?? process.argv[2];
const summary = entrada && existsSync(entrada) ? JSON.parse(readFileSync(entrada, "utf8")) : undefined;
console.log(`relatório escrito em ${escrever(summary, argumento("--csv"))}`);
