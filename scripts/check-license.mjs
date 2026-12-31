#!/usr/bin/env node
/**
 * Licença do repositório: o `LICENSE` da raiz é a fonte única.
 *
 * Confere os metadados de todo manifesto que declara licença, para que nenhum
 * pacote volte a dizer "MIT" nem aponte para um arquivo que não existe:
 *   - `Cargo.toml`: `[package]` precisa de `license-file` (próprio ou herdado do
 *     workspace) e não pode ter `license`; o caminho tem que cair no `LICENSE`.
 *   - `package.json`: `license` tem que ser `SEE LICENSE IN LICENSE`.
 *
 * `license-file` herdado do workspace é relativo à raiz do workspace (Cargo
 * Book, `[workspace.package]`); o próprio é relativo à raiz do pacote.
 *
 * Uso: node scripts/check-license.mjs
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ESPERADO_PKG = "SEE LICENSE IN LICENSE";
const IGNORAR = new Set(["node_modules", "target", "dist", "build"]);

const ler = (caminho) => readFileSync(caminho, "utf8");
const semAspas = (valor) => valor.replace(/^["']/, "").replace(/["']$/, "");

// Parser mínimo de TOML: só as seções e os pares `chave = valor` de primeiro nível.
const secoes = (texto) => {
  const mapa = new Map();
  let atual = "";
  for (const bruta of texto.split("\n")) {
    const linha = bruta.trim();
    if (linha === "" || linha.startsWith("#")) continue;
    const cabecalho = linha.match(/^\[([^\]]+)\]$/);
    if (cabecalho) {
      atual = cabecalho[1].trim();
      continue;
    }
    const par = linha.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/);
    if (!par) continue;
    if (!mapa.has(atual)) mapa.set(atual, new Map());
    mapa.get(atual).set(par[1], par[2].trim());
  }
  return mapa;
};

/**
 * Confere a licença de todos os manifestos abaixo de `raiz`.
 *
 * Devolve os dados em vez de imprimir: é o que deixa o teste montar uma árvore
 * de mentira e conferir as violações sem depender do repositório de verdade.
 * `raiz` é parâmetro para o mesmo motivo — e porque um script que só sabe
 * olhar a própria pasta não tem como ser testado.
 */
export function verificarLicenca(raiz = RAIZ) {
  const LICENCA = join(raiz, "LICENSE");
  const violacoes = [];
  const violar = (caminho, mensagem) => violacoes.push(`${relative(raiz, caminho)}: ${mensagem}`);

const manifestos = [];
const varrer = (dir) => {
  for (const entrada of readdirSync(dir, { withFileTypes: true })) {
    if (entrada.name.startsWith(".") || IGNORAR.has(entrada.name)) continue;
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) varrer(caminho);
    else if (entrada.name === "Cargo.toml" || entrada.name === "package.json") manifestos.push(caminho);
  }
};
varrer(raiz);

// O LICENSE em si: existe e não é MIT.
const textoLicenca = existsSync(LICENCA) ? ler(LICENCA) : "";
if (textoLicenca === "") {
  violar(LICENCA, "LICENSE ausente: o repositório precisa do arquivo na raiz");
} else {
  if (/MIT License/i.test(textoLicenca) || /Permission is hereby granted, free of charge/i.test(textoLicenca)) {
    violar(LICENCA, "texto de licença MIT: o repositório não é MIT");
  }
  if (!/Licen[cç]a MonitorBoard/.test(textoLicenca)) {
    violar(LICENCA, "não parece o texto canônico: falta o título \"Licença MonitorBoard\"");
  }
}

const raizDoWorkspace = (dirPacote) => {
  let dir = dirPacote;
  for (;;) {
    const candidato = join(dir, "Cargo.toml");
    if (existsSync(candidato) && secoes(ler(candidato)).has("workspace")) return candidato;
    const pai = dirname(dir);
    if (pai === dir) return null;
    dir = pai;
  }
};

let crates = 0;
let pacotes = 0;

for (const manifesto of manifestos.filter((m) => m.endsWith("Cargo.toml"))) {
  crates += 1;
  const declarado = secoes(ler(manifesto));
  for (const [nome, secao] of [
    ["[package]", declarado.get("package")],
    ["[workspace.package]", declarado.get("workspace.package")],
  ]) {
    if (secao?.has("license")) {
      violar(manifesto, `${nome} declara license = ${secao.get("license")}; a licença é o arquivo LICENSE`);
    }
  }

  const pacote = declarado.get("package");
  if (!pacote) continue; // manifesto virtual: só declara o workspace

  const herdado = pacote.get("license-file.workspace");
  const proprio = pacote.get("license-file");
  if (!proprio && herdado !== "true") {
    violar(manifesto, "[package] sem license-file: aponte para o LICENSE da raiz");
    continue;
  }

  let alvo;
  if (herdado === "true") {
    const raiz = raizDoWorkspace(dirname(manifesto));
    const doWorkspace = raiz && secoes(ler(raiz)).get("workspace.package")?.get("license-file");
    if (!doWorkspace) {
      violar(manifesto, "license-file herdado, mas o workspace não declara [workspace.package] license-file");
      continue;
    }
    alvo = resolve(dirname(raiz), semAspas(doWorkspace));
  } else {
    alvo = resolve(dirname(manifesto), semAspas(proprio));
  }

  if (!existsSync(alvo)) {
    violar(manifesto, `license-file aponta para ${relative(raiz, alvo)}, que não existe`);
  } else if (ler(alvo) !== textoLicenca) {
    violar(manifesto, `license-file aponta para ${relative(raiz, alvo)}, que não é o LICENSE da raiz`);
  }
}

for (const manifesto of manifestos.filter((m) => m.endsWith("package.json"))) {
  pacotes += 1;
  let dados;
  try {
    dados = JSON.parse(ler(manifesto));
  } catch {
    violar(manifesto, "package.json ilegível");
    continue;
  }
  if (dados.license !== ESPERADO_PKG) {
    violar(manifesto, `license = ${JSON.stringify(dados.license ?? null)}; use "${ESPERADO_PKG}"`);
  }
}

// Varredura que não acha manifesto nenhum não é repositório limpo: é varredura
// quebrada. Antes, uma pasta renomeada ou um `IGNORAR` a mais deixava o gate
// verde com zero arquivos conferidos — o pior tipo de verde.
if (crates === 0 && pacotes === 0) {
  violar(raiz, "nenhum manifesto encontrado: a varredura não achou Cargo.toml nem package.json");
}

return { violacoes, crates, pacotes };
}

/** O relatório e o código de saída: o mesmo texto de antes, agora sobre os dados. */
export function relatar({ violacoes, crates, pacotes }) {
  if (violacoes.length > 0) {
    console.error(`check-license: ${violacoes.length} violacao(oes)`);
    for (const violacao of violacoes) console.error(`  ${violacao}`);
    return 1;
  }
  console.log(`check-license: ok (${crates} Cargo.toml, ${pacotes} package.json)`);
  return 0;
}

if (process.argv[1]?.endsWith("check-license.mjs")) {
  process.exit(relatar(verificarLicenca()));
}
