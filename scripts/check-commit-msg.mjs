#!/usr/bin/env node
/**
 * Formato do commit (#874): gitmoji + `tipo(escopo): descrição`, em português,
 * e sem co-autoria de ferramenta.
 *
 * Roda no hook `commit-msg`, com o caminho da mensagem como argumento. Também
 * serve de função pura (`validar`) para o teste.
 */
import { readFileSync } from "node:fs";

/** Os gitmojis que o projeto usa. Lista fechada de propósito: emoji aleatório não informa nada. */
export const GITMOJIS = [
  "✨", "🐛", "📝", "🎨", "♻️", "⚡", "🔒", "🔧", "🚦", "🧪", "📚", "📖",
  "🐳", "🩺", "🗺️", "📥", "⌘", "🪝", "🔐", "⬆️", "🔁", "🚀", "🧹", "🏗️",
];

const TIPOS = [
  "feat", "fix", "docs", "style", "refactor", "perf", "test", "chore",
  "ci", "build", "security",
];

const CABECALHO = /^(?<emoji>\S+)\s(?<tipo>[a-z]+)(?:\((?<escopo>[a-z0-9-]+)\))?: (?<descricao>.+)$/u;

/**
 * Valida a mensagem inteira e devolve a lista de problemas.
 *
 * Vazio significa que passou. Cada problema é uma frase que diz o que fazer,
 * porque quem lê é quem acabou de errar o formato.
 */
export function validar(mensagem) {
  const linhas = mensagem.replace(/\r\n/g, "\n").split("\n");
  const cabecalho = (linhas[0] ?? "").trim();
  const problemas = [];

  if (!cabecalho) return ["A mensagem está vazia."];
  if (cabecalho.startsWith("Merge ") || cabecalho.startsWith("Revert ")) return [];

  const partes = CABECALHO.exec(cabecalho);
  if (!partes?.groups) {
    problemas.push(
      `Cabeçalho fora do formato. Use: <gitmoji> <tipo>(<escopo>): <descrição> — por exemplo "🐛 fix(api): o prazo chega em ISO". Recebi: "${cabecalho}".`,
    );
  } else {
    const { emoji, tipo, descricao } = partes.groups;
    if (!GITMOJIS.includes(emoji)) {
      problemas.push(`Gitmoji "${emoji}" não está na lista do projeto. Veja scripts/check-commit-msg.mjs.`);
    }
    if (!TIPOS.includes(tipo)) {
      problemas.push(`Tipo "${tipo}" não é um dos aceitos: ${TIPOS.join(", ")}.`);
    }
    if (descricao.trim().length < 8) {
      problemas.push("A descrição precisa dizer o que mudou, em português, com pelo menos 8 caracteres.");
    }
    if (cabecalho.length > 100) {
      problemas.push("O cabeçalho passou de 100 caracteres. O detalhe vai no corpo.");
    }
  }

  const coautor = linhas.find((l) => /^co-authored-by:/i.test(l.trim()));
  if (coautor) {
    problemas.push("Sem co-autoria de ferramenta: o commit é de quem escreveu o código.");
  }

  return problemas;
}

/** Lê o arquivo que o git passa como argumento e sai com código 1 se houver problema. */
function principal() {
  const caminho = process.argv[2];
  if (!caminho) {
    console.error("uso: node scripts/check-commit-msg.mjs <arquivo-da-mensagem>");
    process.exit(2);
  }

  const problemas = validar(readFileSync(caminho, "utf8"));
  if (problemas.length === 0) return;

  console.error("A mensagem do commit não passou:\n");
  for (const problema of problemas) console.error(`  - ${problema}`);
  console.error("\nO formato está no CONTRIBUTING.md, seção \"Fluxo\".");
  process.exit(1);
}

if (process.argv[1]?.endsWith("check-commit-msg.mjs")) principal();
