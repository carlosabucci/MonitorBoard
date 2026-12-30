#!/usr/bin/env node
/**
 * Varredura de texto de interface fora do dicionário (#177).
 *
 * A regra do CONTRIBUTING é "texto de interface sempre pelo `texto()`, nunca
 * literal no JSX". Ela já foi quebrada dezenas de vezes sem quebrar o build:
 * `texto("chave")` garante a chave, não garante que ninguém escreveu
 * `<span>Salvar</span>` ao lado. Este script lê o JSX de verdade — com o parser
 * do TypeScript, não com regex — e reprova texto solto e `aria-label`,
 * `title`, `placeholder` e `alt` escritos na mão.
 *
 * O que ele NÃO vê, de propósito: nome próprio, número, símbolo e conteúdo que
 * vem da API. Isso é dado, não rótulo. A lista `PERMITIDOS` guarda o que é
 * dado de demonstração ou unidade, com o motivo ao lado: um teste que precisa
 * de lista de exceção pequena e explicada é melhor que um que ninguém entende.
 *
 * Uso: `npm run i18n:scan` no app. Sai 1 quando acha.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import ts from "typescript";

/** Atributo cujo valor é texto que a pessoa lê. */
const ATRIBUTOS = new Set([
  "aria-label",
  "aria-description",
  "aria-roledescription",
  "aria-valuetext",
  "alt",
  "placeholder",
  "title",
]);

/**
 * Fora da regra hoje, com o motivo. Arquivo que sai da lista entra na varredura
 * sozinho — não é allowlist de ocorrência, é de arquivo.
 */
const FORA_DO_ESCOPO = new Map([
  ["App.tsx", "ainda carrega as telas antigas inline, que saem com o #286; o que é casca já vem do dicionário"],
  ["UiCatalog.tsx", "catálogo de primitivos para desenvolvimento, não é tela do produto"],
  ["CartoesVariacoes.tsx", "variação de cartão para o catálogo"],
  ["CartoesVariacoes2.tsx", "variação de cartão para o catálogo"],
]);

/** Ocorrência que é dado ou unidade, não rótulo: exata, com o motivo. */
const PERMITIDOS = new Map([
  ["h", "unidade de hora ao lado do número"],
  ["MonitorBoard", "nome do produto, no alt do logo"],
  ["Inserth", "nome da empresa"],
  ["Rafael Alves", "nome de exemplo no placeholder do cadastro"],
  ["Migrar o serviço de tarefas para Rust", "conteúdo da tarefa de demonstração do modal"],
  ["API em Rust · responsável Diego Prado · prazo 30 dez", "conteúdo da tarefa de demonstração do modal"],
  ["Em andamento · prioridade alta", "conteúdo da tarefa de demonstração do modal"],
]);

/** Arquivo legado: as telas antigas, que convivem com as novas até o #286. */
const LEGADO = /^Page\w*\.tsx$/;

/** Sem JSX, sem texto de JSX. */
const SEM_JSX = new Set(["i18n.ts", "i18n-plural.ts", "format.ts", "api.ts"]);

const TEM_LETRA = /\p{L}/u;

/** O arquivo entra na varredura? */
function entra(nome) {
  if (!/\.tsx?$/.test(nome)) return false;
  if (nome.includes(".test.") || nome.endsWith(".test-d.ts")) return false;
  if (LEGADO.test(nome) || SEM_JSX.has(nome) || FORA_DO_ESCOPO.has(nome)) return false;
  return true;
}

function arquivos(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
    const caminho = path.join(dir, entrada.name);
    if (entrada.isDirectory()) return arquivos(caminho);
    return entra(entrada.name) ? [caminho] : [];
  });
}

/** Texto que vale reclamar: tem letra e não está na lista de dado/unidade. */
function reclamar(texto) {
  const limpo = texto.replace(/\s+/g, " ").trim();
  return limpo !== "" && TEM_LETRA.test(limpo) && !PERMITIDOS.has(limpo);
}

function textoDoAtributo(no, fonte) {
  if (!no.initializer) return null;
  if (ts.isStringLiteral(no.initializer)) return no.initializer.text;
  if (ts.isJsxExpression(no.initializer) && no.initializer.expression && ts.isStringLiteral(no.initializer.expression)) {
    return no.initializer.expression.text;
  }
  return null;
}

/**
 * Lê cada arquivo e devolve o que está fora do dicionário.
 *
 * @param {string} raiz diretório `src` do app
 * @returns {{arquivo: string, linha: number, tipo: string, texto: string}[]}
 */
export function varrer(raiz) {
  const achados = [];

  for (const arquivo of arquivos(raiz)) {
    const conteudo = fs.readFileSync(arquivo, "utf8");
    const fonte = ts.createSourceFile(
      arquivo,
      conteudo,
      ts.ScriptTarget.Latest,
      true,
      arquivo.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );

    const visitar = (no) => {
      if (ts.isJsxText(no) && reclamar(no.text)) {
        const { line } = fonte.getLineAndCharacterOfPosition(no.getStart(fonte));
        achados.push({ arquivo, linha: line + 1, tipo: "texto", texto: no.text.replace(/\s+/g, " ").trim() });
      }

      if (ts.isJsxAttribute(no) && ATRIBUTOS.has(no.name.getText(fonte))) {
        const valor = textoDoAtributo(no, fonte);
        if (valor !== null && reclamar(valor)) {
          const { line } = fonte.getLineAndCharacterOfPosition(no.getStart(fonte));
          achados.push({ arquivo, linha: line + 1, tipo: no.name.getText(fonte), texto: valor.trim() });
        }
      }

      ts.forEachChild(no, visitar);
    };

    visitar(fonte);
  }

  return achados;
}

/** `caminho:linha  tipo  texto`, relativo à raiz do app. */
export function formatar(achados, base) {
  return achados.map((a) => `${path.relative(base, a.arquivo)}:${a.linha}  ${a.tipo}  ${a.texto}`);
}

function principal() {
  const app = path.resolve(import.meta.dirname, "..");
  const achados = varrer(path.join(app, "src"));

  if (achados.length === 0) {
    console.log("Texto de interface: tudo no dicionário.");
    return;
  }

  console.error(`Texto de interface fora do dicionário: ${achados.length}`);
  for (const linha of formatar(achados, app)) console.error(`  ${linha}`);
  console.error("\nUse texto(\"chave\") com a chave nos três idiomas em src/i18n.ts.");
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename)) principal();
