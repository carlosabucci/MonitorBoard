#!/usr/bin/env node
/**
 * Dataset determinístico do harness de carga (#832).
 *
 * O k6 precisa de volume para medir paginação, índice e relatório: numa base de
 * demonstração com 20 tarefas, tudo responde em 3 ms e o número não diz nada.
 * Este script cria 10 mil tarefas, 5 mil lançamentos e um ano de atividade.
 *
 * Regras:
 * - **Determinístico**: a mesma semente dá o mesmo dataset, sempre. Sem isso,
 *   dois relatórios de carga não são comparáveis.
 * - **Marcado**: tudo nasce com o prefixo `perf-`, e `--limpar` apaga só isso —
 *   o seed de demonstração e dado de gente de verdade ficam intactos.
 * - **Idempotente por limpeza**: rodar de novo antes de limpar duplica o volume.
 *   O caminho é `--limpar` e depois semear.
 *
 * Uso:
 *   node server/perf/seed.mjs                      # 10 mil tarefas, 5 mil lançamentos, 12 meses
 *   node server/perf/seed.mjs --tarefas 1000       # volume menor, para ensaio
 *   node server/perf/seed.mjs --limpar             # apaga o que este script criou
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const NEST = join(AQUI, "..", "nest-api");

/** Prefixo de tudo que este script cria: é o que o `--limpar` usa como filtro. */
export const MARCA = "perf-";

/** PRNG mulberry32: pequeno, determinístico e sem dependência. */
export function sorteador(semente) {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A URL do banco: do ambiente ou do `.env` da API.
 *
 * Ler o `.env` daqui evita pedir a mesma variável duas vezes para quem só quer
 * rodar o seed no ambiente que o `npm run ambiente` já subiu.
 */
export function urlDoBanco(env = process.env, ler = (caminho) => readFileSync(caminho, "utf8")) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const caminho = join(NEST, ".env");
  let conteudo;
  try {
    conteudo = ler(caminho);
  } catch {
    throw new Error(`sem DATABASE_URL no ambiente e sem ${caminho}`);
  }
  const linha = conteudo.split("\n").find((l) => l.startsWith("DATABASE_URL="));
  if (!linha) throw new Error(`sem DATABASE_URL em ${caminho}`);
  return linha
    .slice("DATABASE_URL=".length)
    .trim()
    .replace(/^["']|["']$/gu, "");
}

/**
 * O cliente Prisma vem do `nest-api`, que é quem tem o schema gerado.
 *
 * Quando falta dependência, o erro do `require` fala em caminho de módulo e não
 * em comando para rodar — quem chega no repositório não tem como adivinhar.
 */
function cliente() {
  const require = createRequire(join(NEST, "package.json"));
  let PrismaClient;
  try {
    ({ PrismaClient } = require("@prisma/client"));
  } catch {
    throw new Error(
      "faltam as dependências da API: rode `npm --prefix server/nest-api ci && npm --prefix server/nest-api exec prisma generate`",
    );
  }
  return new PrismaClient({ datasources: { db: { url: urlDoBanco() } } });
}

const STATUS = ["todo", "in_progress", "review", "done", "cancelled"];
const PRIORIDADES = ["low", "medium", "high", "urgent"];
const TIPOS = ["revenue", "expense", "transfer"];
const CATEGORIAS = ["Infra", "Marketing", "Ferramentas", "Pessoas", "Vendas"];

const escolher = (sortear, lista) => lista[Math.floor(sortear() * lista.length)];

async function semearTarefas(prisma, { quantidade, pessoas, projetos, meses, sortear }) {
  const agora = Date.now();
  const janela = meses * 30 * 86_400_000;
  const lote = 1000;
  for (let inicio = 0; inicio < quantidade; inicio += lote) {
    const linhas = [];
    for (let i = inicio; i < Math.min(inicio + lote, quantidade); i++) {
      const status = escolher(sortear, STATUS);
      const criadoEm = new Date(agora - Math.floor(sortear() * janela));
      linhas.push({
        title: `${MARCA}tarefa ${i}`,
        description: "Linha do dataset de carga (#832).",
        tag: "Perf",
        tagClass: "tag-default",
        status,
        priority: escolher(sortear, PRIORIDADES),
        dueDate: new Date(criadoEm.getTime() + 7 * 86_400_000),
        completedAt: status === "done" ? new Date(criadoEm.getTime() + 2 * 86_400_000) : null,
        creatorId: escolher(sortear, pessoas).id,
        assigneeId: escolher(sortear, pessoas).id,
        projectId: projetos.length ? escolher(sortear, projetos).id : null,
        createdAt: criadoEm,
        updatedAt: criadoEm,
      });
    }
    await prisma.task.createMany({ data: linhas });
  }
}

async function semearLancamentos(prisma, { quantidade, pessoas, meses, sortear }) {
  const agora = Date.now();
  const janela = meses * 30 * 86_400_000;
  const lote = 1000;
  for (let inicio = 0; inicio < quantidade; inicio += lote) {
    const linhas = [];
    for (let i = inicio; i < Math.min(inicio + lote, quantidade); i++) {
      const quando = new Date(agora - Math.floor(sortear() * janela));
      linhas.push({
        description: `${MARCA}lançamento ${i}`,
        amount: Number((sortear() * 5000 + 10).toFixed(2)),
        type: escolher(sortear, TIPOS),
        category: escolher(sortear, CATEGORIAS),
        tag: "Perf",
        tagColor: "var(--blue)",
        status: sortear() > 0.3 ? "paid" : "pending",
        date: quando,
        createdById: escolher(sortear, pessoas).id,
        createdAt: quando,
        updatedAt: quando,
      });
    }
    await prisma.financeTransaction.createMany({ data: linhas });
  }
}

async function semearAtividade(prisma, { quantidade, pessoas, meses, sortear }) {
  const agora = Date.now();
  const janela = meses * 30 * 86_400_000;
  const lote = 1000;
  for (let inicio = 0; inicio < quantidade; inicio += lote) {
    const linhas = [];
    for (let i = inicio; i < Math.min(inicio + lote, quantidade); i++) {
      const quando = new Date(agora - Math.floor(sortear() * janela));
      linhas.push({
        userId: escolher(sortear, pessoas).id,
        text: `${MARCA}atividade ${i}`,
        entityType: "task",
        createdAt: quando,
      });
    }
    await prisma.activity.createMany({ data: linhas });
  }
}

/** Apaga só o que este script criou. Devolve quantas linhas saíram de cada tabela. */
export async function limpar(prisma) {
  const tarefas = await prisma.task.deleteMany({ where: { title: { startsWith: MARCA } } });
  const lancamentos = await prisma.financeTransaction.deleteMany({
    where: { description: { startsWith: MARCA } },
  });
  const atividades = await prisma.activity.deleteMany({ where: { text: { startsWith: MARCA } } });
  return {
    tarefas: tarefas.count,
    lancamentos: lancamentos.count,
    atividades: atividades.count,
  };
}

/**
 * Semeia o dataset inteiro.
 *
 * As pessoas e os projetos vêm do seed de demonstração: criar usuário aqui
 * exigiria senha, papel e convite, e o objetivo é volume de dados, não uma
 * segunda população de gente de mentira.
 */
export async function semear(prisma, opcoes = {}) {
  const {
    tarefas = 10_000,
    lancamentos = 5_000,
    atividade = 5_000,
    meses = 12,
    semente = 42,
  } = opcoes;
  const sortear = sorteador(semente);

  const pessoas = await prisma.user.findMany({ take: 8, select: { id: true } });
  if (pessoas.length === 0) {
    throw new Error("nenhum usuário no banco: rode o seed de demonstração da API primeiro");
  }
  const projetos = await prisma.project.findMany({ take: 5, select: { id: true } });

  const comeco = Date.now();
  await semearTarefas(prisma, { quantidade: tarefas, pessoas, projetos, meses, sortear });
  await semearLancamentos(prisma, { quantidade: lancamentos, pessoas, meses, sortear });
  await semearAtividade(prisma, { quantidade: atividade, pessoas, meses, sortear });

  return {
    tarefas,
    lancamentos,
    atividade,
    pessoas: pessoas.length,
    projetos: projetos.length,
    segundos: Number(((Date.now() - comeco) / 1000).toFixed(1)),
  };
}

export function argumentos(argv) {
  const valor = (nome, padrao) => {
    const i = argv.indexOf(`--${nome}`);
    return i >= 0 && argv[i + 1] ? Number(argv[i + 1]) : padrao;
  };
  return {
    limpar: argv.includes("--limpar"),
    tarefas: valor("tarefas", 10_000),
    lancamentos: valor("lancamentos", 5_000),
    atividade: valor("atividade", 5_000),
    meses: valor("meses", 12),
    semente: valor("semente", 42),
  };
}

async function principal() {
  const opcoes = argumentos(process.argv.slice(2));
  const prisma = cliente();
  try {
    if (opcoes.limpar) {
      const saida = await limpar(prisma);
      console.log(
        `limpo: ${saida.tarefas} tarefa(s), ${saida.lancamentos} lançamento(s), ${saida.atividades} atividade(s)`,
      );
      return;
    }
    const resultado = await semear(prisma, opcoes);
    console.log(
      `semeados em ${resultado.segundos}s: ${resultado.tarefas} tarefas, ${resultado.lancamentos} lançamentos, ` +
        `${resultado.atividade} atividades (${resultado.pessoas} pessoas, ${resultado.projetos} projetos)`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) principal();
