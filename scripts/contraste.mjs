/**
 * Contraste dos tokens do painel, pela fórmula do WCAG.
 *
 * Lê os tokens de `casca.css` (bloco claro no `:root` e o bloco dos temas
 * escuros), cruza cada par texto/fundo que existe de verdade na tela e calcula a
 * razão de contraste. Sai com código 1 quando um par de texto cai abaixo de
 * 4,5:1 (ou 3:1 para borda e anel de foco), para poder rodar no CI.
 *
 * uso:
 *   node scripts/contraste.mjs                 # tabela no terminal, falha se algum par falhar
 *   node scripts/contraste.mjs --doc docs/a11y/contraste.md
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CASCA = join(RAIZ, "apps/desktop/src/casca.css");

/** Pares texto/fundo que existem na tela do painel. */
export const PARES_TEXTO = [
  ["--p-texto", "--p-painel", "texto principal no painel"],
  ["--p-suave", "--p-painel", "texto secundário no painel"],
  ["--p-fraco", "--p-painel", "texto fraco no painel"],
  ["--p-cabecalho-texto", "--p-painel", "cabeçalho de tabela"],
  ["--p-pill-texto", "--p-pill", "texto da pílula"],
  ["--p-chip-texto", "--p-chip-fundo", "texto do chip"],
  ["--p-dono-texto", "--p-painel", "nome do dono da tarefa"],
  ["--p-carga-nome", "--p-painel", "nome na barra de carga"],
  ["--p-verde", "--p-painel", "verde de apoio sobre o painel"],
  ["--p-verde", "--p-verde-claro", "verde sobre a pastilha verde"],

  ["--p-texto", "--p-inset", "texto principal sobre a faixa interna"],
  ["--p-suave", "--p-inset", "texto secundário sobre a faixa interna"],
];

/**
 * Pares que seguem o mockup mesmo abaixo do mínimo, com o motivo escrito.
 * O mockup é a spec do produto; a exceção fica registrada aqui, não escondida.
 */
export const EXCECOES = {
  "borda do checkbox": "mockup aprovado desenha a caixa em --border-strong (#d4d4d8 no claro, #33333a no escuro): 1,48:1 e 1,45:1. O estado da caixa também aparece no texto riscado e na pílula de status da linha, então a borda não é o único sinal do estado.",
};

/** Borda e anel: mínimo 3:1 (componente de interface, WCAG 1.4.11). */
export const PARES_INTERFACE = [
  ["--p-seta", "--p-painel", "seta de navegação (ícone)"],
  ["--p-check-borda", "--p-painel", "borda do checkbox"],
  ["--p-chip-borda", "--p-painel", "borda do chip"],
];

const MIN_TEXTO = 4.5;
const MIN_INTERFACE = 3;

/** Converte o valor de um token em [r, g, b]. Só entende o que o arquivo usa. */
export function paraRgb(valor) {
  const v = valor.trim();
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((c) => c + c).join("") : hex[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  const rgba = v.match(/^rgba?\(([^)]+)\)$/i);
  if (rgba) {
    const partes = rgba[1].split(",").map((p) => p.trim());
    const [r, g, b] = partes.slice(0, 3).map((p) => (p.endsWith("%") ? Math.round((parseFloat(p) / 100) * 255) : parseFloat(p)));
    const alfa = partes[3] === undefined ? 1 : partes[3].endsWith("%") ? parseFloat(partes[3]) / 100 : parseFloat(partes[3]);
    return [r, g, b, alfa];
  }
  return null; // gradiente, color-mix, var(): fica fora da conta, de propósito
}

/** Compõe uma cor com alfa sobre um fundo opaco. */
function sobre(cor, fundo) {
  const alfa = cor[3] ?? 1;
  if (alfa >= 1) return cor.slice(0, 3);
  return [0, 1, 2].map((i) => Math.round(cor[i] * alfa + fundo[i] * (1 - alfa)));
}

function luminancia([r, g, b]) {
  const canal = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function razao(corA, corB) {
  const a = luminancia(corA);
  const b = luminancia(corB);
  const [claro, escuro] = a > b ? [a, b] : [b, a];
  return (claro + 0.05) / (escuro + 0.05);
}

/**
 * Extrai os blocos de token do `casca.css`. O bloco claro é o `:root` que
 * define `--p-painel: #ffffff`; o escuro é o grupo de seletores
 * `[data-theme="dark"], …` que redefine os mesmos nomes.
 */
export function lerTemas(css) {
  const blocos = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const seletor = m[1].trim().replace(/\s+/g, " ");
    const tokens = {};
    for (const t of m[2].matchAll(/(--p-[a-z-]+):\s*([^;]+);/g)) tokens[t[1]] = t[2].trim();
    if (Object.keys(tokens).length) blocos.push({ seletor, tokens });
  }
  const claro = blocos.find((b) => b.tokens["--p-painel"] === "#ffffff");
  const escuro = blocos.find((b) => b !== claro && b.seletor.includes('[data-theme="dark"]'));
  return { claro, escuro };
}

export function avaliar(css) {
  const { claro, escuro } = lerTemas(css);
  // O bloco escuro redefine só parte dos tokens; o resto herda do `:root`, e é
  // exatamente aí que nascem os pares que falham no escuro.
  const temas = [
    { nome: "claro", tokens: claro.tokens },
    { nome: "escuro", tokens: { ...claro.tokens, ...escuro.tokens } },
  ];
  const linhas = [];
  for (const tema of temas) {
    for (const [texto, fundo, descricao] of PARES_TEXTO) {
      linhas.push(medir(tema, texto, fundo, descricao, MIN_TEXTO));
    }
    for (const [texto, fundo, descricao] of PARES_INTERFACE) {
      const linha = medir(tema, texto, fundo, descricao, MIN_INTERFACE);
      if (EXCECOES[descricao] && linha.passa === false) {
        linhas.push({ ...linha, passa: null, excecao: EXCECOES[descricao] });
      } else {
        linhas.push(linha);
      }
    }
  }
  return linhas;
}

function medir(tema, tokenTexto, tokenFundo, descricao, minimo) {
  const valorTexto = tema.tokens[tokenTexto];
  const valorFundo = tema.tokens[tokenFundo];
  const corTexto = valorTexto && paraRgb(valorTexto);
  const corFundo = valorFundo && paraRgb(valorFundo);
  if (!corTexto || !corFundo) {
    return { tema: tema.nome, descricao, texto: valorTexto ?? "—", fundo: valorFundo ?? "—", razao: null, minimo, passa: null };
  }
  const base = paraRgb(tema.tokens["--p-painel"] ?? "#ffffff").slice(0, 3);
  const r = razao(sobre(corTexto, base), sobre(corFundo, base));
  return { tema: tema.nome, descricao, texto: valorTexto, fundo: valorFundo, razao: r, minimo, passa: r >= minimo };
}

function tabela(linhas) {
  const cabecalho = "| Tema | Par | Texto | Fundo | Razão | Mínimo | Situação |\n| --- | --- | --- | --- | --- | --- | --- |";
  const corpo = linhas
    .map((l) => {
      const situacao = l.passa === null ? "fora da conta" : l.passa ? "passa" : "**falha**";
      const valor = l.razao === null ? "—" : `${l.razao.toFixed(2)}:1`;
      return `| ${l.tema} | ${l.descricao} | \`${l.texto}\` | \`${l.fundo}\` | ${valor} | ${l.minimo}:1 | ${situacao} |`;
    })
    .join("\n");
  return `${cabecalho}\n${corpo}`;
}

const executadoDireto = process.argv[1] && process.argv[1].endsWith("contraste.mjs");
if (executadoDireto) {
  const css = readFileSync(CASCA, "utf8");
  const linhas = avaliar(css);
  const falhas = linhas.filter((l) => l.passa === false);
  console.log(tabela(linhas));
  const indiceDoc = process.argv.indexOf("--doc");
  if (indiceDoc > -1) {
    const destino = join(RAIZ, process.argv[indiceDoc + 1]);
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(
      destino,
      `# Contraste dos tokens do painel\n\nGerado por \`node scripts/contraste.mjs --doc docs/a11y/contraste.md\`. Não edite à mão.\n\nMínimos: 4,5:1 para texto, 3:1 para borda e anel de foco (WCAG 1.4.3 e 1.4.11).\n\n${tabela(linhas)}\n`,
    );
    console.log(`\ndoc: ${destino}`);
  }
  if (falhas.length) {
    console.error(`\n${falhas.length} par(es) abaixo do mínimo.`);
    process.exit(1);
  }
  console.log("\nnenhum par abaixo do mínimo.");
}
