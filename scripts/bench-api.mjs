#!/usr/bin/env node
/**
 * Medição das metas de resposta e memória da API (#831).
 *
 * O `bench.mjs` mede o tamanho do app, que se mede sozinho. A API não: p95, taxa
 * de erro e memória residente só existem com a API de pé e dados dentro. Este
 * script faz a medição curta que fecha essa lacuna, contra uma API já no ar:
 *
 *   node scripts/bench-api.mjs                 # mede e escreve docs/bench/api-<data>.md
 *   node scripts/bench-api.mjs --check         # mede e sai 1 quando estoura a meta
 *   node scripts/bench-api.mjs --gravar        # também atualiza o `medido` em docs/requisitos.json
 *
 * O número não é escolhido aqui: vem de `docs/requisitos.json` (p95 de 250 ms,
 * erro abaixo de 1%, memória residente até 300 MB). Medição sem data e sem
 * comando não vale — a mesma regra de `docs/requisitos.md`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const REQUISITOS = join(RAIZ, "docs/requisitos.json");
const BENCH = join(RAIZ, "docs", "bench");

/** As rotas quentes, com o nome que a meta usa. */
export const ROTAS = [
  { nome: "tarefas", caminho: "/api/v1/tasks" },
  { nome: "projetos", caminho: "/api/v1/projects" },
  { nome: "relatorios", caminho: "/api/v1/reports" },
];

/** Percentil de uma lista de números já ordenada (interpolação linear). */
export function percentil(ordenados, p) {
  if (ordenados.length === 0) return null;
  const posicao = (ordenados.length - 1) * (p / 100);
  const base = Math.floor(posicao);
  const resto = posicao - base;
  const proximo = ordenados[base + 1] ?? ordenados[base];
  return Number((ordenados[base] + resto * (proximo - ordenados[base])).toFixed(1));
}

/** As metas da API, lidas do documento — não escritas de novo aqui. */
export function metas(requisitos) {
  const porChave = new Map(requisitos.api.map((linha) => [linha.chave, linha]));
  return {
    p95: porChave.get("api-p95")?.meta ?? 250,
    erro: porChave.get("api-erro")?.meta ?? 1,
    memoria: porChave.get("api-memoria")?.meta ?? 300,
  };
}

/** O que passou e o que estourou, em uma linha por meta. */
export function avaliar(medido, meta) {
  return [
    {
      nome: "p95 das rotas quentes",
      valor: medido.p95,
      unidade: "ms",
      meta: meta.p95,
      ok: medido.p95 === null ? false : medido.p95 <= meta.p95,
    },
    {
      nome: "taxa de erro",
      valor: medido.erroPct,
      unidade: "%",
      meta: meta.erro,
      ok: medido.erroPct <= meta.erro,
    },
    {
      nome: "memória residente",
      valor: medido.rssMb,
      unidade: "MB",
      meta: meta.memoria,
      // Sem o token de observabilidade a API não conta a memória: não medido não é aprovado.
      ok: medido.rssMb !== null && medido.rssMb <= meta.memoria,
    },
  ];
}

function argumentos(argv) {
  const valor = (nome, padrao) => {
    const i = argv.indexOf(`--${nome}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : padrao;
  };
  return {
    base: (valor("base-url", process.env.BENCH_BASE_URL ?? "http://localhost:3000")).replace(/\/+$/u, ""),
    requisicoes: Number(valor("requisicoes", "100")),
    email: valor("email", process.env.PERF_EMAIL ?? "rafael@inserth.com"),
    senha: valor("senha", process.env.PERF_PASSWORD ?? "senha-de-demonstracao"),
    token: valor("token", process.env.OBSERVABILITY_TOKEN ?? ""),
    check: argv.includes("--check"),
    gravar: argv.includes("--gravar"),
    saida: valor("saida", null),
  };
}

async function entrar(opcoes) {
  const resposta = await fetch(`${opcoes.base}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: opcoes.email, password: opcoes.senha }),
  });
  if (!resposta.ok) {
    throw new Error(
      `login falhou com ${resposta.status}. A API precisa estar de pé com o seed de demonstração ` +
        `(PERF_EMAIL/PERF_PASSWORD).`,
    );
  }
  const corpo = await resposta.json();
  // A API embrulha toda resposta em `{ success, timestamp, data }`
  // (`TransformInterceptor`). Ler `data` quando existe e o corpo cru quando
  // não existe cobre as duas formas sem quebrar os testes que montam o mock.
  const dados = corpo?.data ?? corpo;
  if (!dados.accessToken) throw new Error("login sem accessToken (2FA ligado nesta conta?)");
  return dados.accessToken;
}

/** Uma medição: aquece, mede N requisições por rota e lê a memória do health. */
export async function medir(opcoes, dependencias = {}) {
  const buscar = dependencias.fetch ?? fetch;
  const token = dependencias.token ?? (await entrar(opcoes));
  const cabecalho = { Authorization: `Bearer ${token}` };

  // Aquecimento: a primeira requisição paga conexão, JIT e cache. Contar isso
  // no p95 mede o primeiro acesso, não a API em uso.
  for (const rota of ROTAS) {
    await buscar(`${opcoes.base}${rota.caminho}`, { headers: cabecalho });
  }

  const duracoes = [];
  let falhas = 0;
  let total = 0;
  for (let i = 0; i < opcoes.requisicoes; i++) {
    for (const rota of ROTAS) {
      const comeco = performance.now();
      const resposta = await buscar(`${opcoes.base}${rota.caminho}`, { headers: cabecalho });
      duracoes.push(performance.now() - comeco);
      total += 1;
      if (!resposta.ok) falhas += 1;
    }
  }

  const ordenadas = [...duracoes].sort((a, b) => a - b);
  const health = await buscar(`${opcoes.base}/api/v1/health`, {
    headers: opcoes.token ? { ...cabecalho, "X-Metrics-Token": opcoes.token } : cabecalho,
  });
  const corpoHealth = health.ok ? await health.json() : {};
  // Mesmo embrulho do login: `/health` responde dentro de `data`.
  const dadosHealth = corpoHealth?.data ?? corpoHealth;

  return {
    data: new Date().toISOString().slice(0, 10),
    requisicoes: total,
    p50: percentil(ordenadas, 50),
    p95: percentil(ordenadas, 95),
    p99: percentil(ordenadas, 99),
    erroPct: Number(((falhas / Math.max(total, 1)) * 100).toFixed(2)),
    rssMb: dadosHealth?.checks?.memory?.rssMb ?? null,
    heapDetalhe: dadosHealth?.checks?.memory?.detail ?? null,
  };
}

/** O relatório em markdown, no mesmo formato de `docs/bench/app-<data>.md`. */
export function formatar(medido, avaliado) {
  const linhas = [
    `# API — ${medido.data}`,
    "",
    `Medido com \`node scripts/bench-api.mjs\` (${medido.requisicoes} requisições).`,
    "",
    "| métrica | medido | meta | situação |",
    "| --- | --- | --- | --- |",
  ];
  for (const linha of avaliado) {
    const valor = linha.valor === null ? "não medido" : `${linha.valor} ${linha.unidade}`;
    linhas.push(
      `| ${linha.nome} | ${valor} | ${linha.meta} ${linha.unidade} | ${linha.ok ? "ok" : "acima da meta"} |`,
    );
  }
  linhas.push("", `p50 ${medido.p50} ms · p99 ${medido.p99} ms · ${medido.requisicoes} requisições`);
  if (medido.rssMb === null) {
    linhas.push(
      "",
      "Memória não medida: `/health` só devolve `checks` com `OBSERVABILITY_TOKEN` (cabeçalho `X-Metrics-Token`).",
    );
  }
  return `${linhas.join("\n")}\n`;
}

/** Atualiza o `medido` das três linhas da API em `docs/requisitos.json`. */
export function gravar(requisitos, medido) {
  const porChave = { "api-p95": medido.p95, "api-erro": medido.erroPct, "api-memoria": medido.rssMb };
  const atualizado = structuredClone(requisitos);
  for (const linha of atualizado.api) {
    if (!(linha.chave in porChave)) continue;
    linha.medido = porChave[linha.chave];
    linha.medidoEm = medido.data;
  }
  return atualizado;
}

async function principal() {
  const opcoes = argumentos(process.argv.slice(2));
  const requisitos = JSON.parse(readFileSync(REQUISITOS, "utf8"));
  const medido = await medir(opcoes);
  const avaliado = avaliar(medido, metas(requisitos));

  console.log(formatar(medido, avaliado));
  if (!existsSync(BENCH)) mkdirSync(BENCH, { recursive: true });
  const destino = opcoes.saida ?? join(BENCH, `api-${medido.data}.md`);
  writeFileSync(destino, formatar(medido, avaliado));
  console.log(`relatório em ${destino}`);

  if (opcoes.gravar) {
    writeFileSync(REQUISITOS, `${JSON.stringify(gravar(requisitos, medido), null, 2)}\n`);
    console.log("docs/requisitos.json atualizado");
  }
  if (opcoes.check && avaliado.some((linha) => !linha.ok)) {
    console.error("meta da API estourada");
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await principal();
}
