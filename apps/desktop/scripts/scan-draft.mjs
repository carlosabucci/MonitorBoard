import ts from "typescript";
import fs from "node:fs";
import path from "node:path";

const RAIZ = process.argv[2] ?? "src";
const ATRIBUTOS = new Set(["aria-label", "title", "placeholder", "alt", "aria-description", "aria-roledescription", "aria-valuetext"]);
const TEM_LETRA = /\p{L}/u;

function arquivos(dir) {
  const saida = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) saida.push(...arquivos(p));
    else if (/\.tsx?$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) saida.push(p);
  }
  return saida;
}

const achados = [];
for (const arquivo of arquivos(RAIZ)) {
  const texto = fs.readFileSync(arquivo, "utf8");
  const sf = ts.createSourceFile(arquivo, texto, ts.ScriptTarget.Latest, true, arquivo.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const { line } = sf.getLineAndCharacterOfPosition(0);
  function visitar(no) {
    if (ts.isJsxText(no)) {
      const t = no.text.replace(/\s+/g, " ").trim();
      if (t && TEM_LETRA.test(t)) {
        const pos = sf.getLineAndCharacterOfPosition(no.getStart(sf));
        achados.push({ arquivo, linha: pos.line + 1, tipo: "jsx", texto: t });
      }
    }
    if (ts.isJsxAttribute(no) && ATRIBUTOS.has(no.name.getText(sf)) && no.initializer && ts.isStringLiteral(no.initializer)) {
      const t = no.initializer.text.trim();
      if (t && TEM_LETRA.test(t)) {
        const pos = sf.getLineAndCharacterOfPosition(no.getStart(sf));
        achados.push({ arquivo, linha: pos.line + 1, tipo: `attr:${no.name.getText(sf)}`, texto: t });
      }
    }
    ts.forEachChild(no, visitar);
  }
  visitar(sf);
}
const porArquivo = new Map();
for (const a of achados) porArquivo.set(a.arquivo, (porArquivo.get(a.arquivo) ?? 0) + 1);
console.log("total", achados.length);
for (const [f, n] of [...porArquivo].sort((a, b) => b[1] - a[1])) console.log(String(n).padStart(4), f);
if (process.argv.includes("--lista")) for (const a of achados) console.log(`${a.arquivo}:${a.linha}\t${a.tipo}\t${a.texto.slice(0,80)}`);
