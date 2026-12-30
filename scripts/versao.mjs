#!/usr/bin/env node
/**
 * Versão única (#875): o número mora num arquivo e chega aos outros por script.
 *
 * A versão do produto estava escrita à mão em seis lugares e já divergia: a raiz
 * e a UI em `3.1.0`, a API em `1.0.0` e o casco em `1.0.1`. O `release.yml`
 * compara a tag com o `tauri.conf.json`, então divergência ali é release com
 * número errado — e ninguém percebe até o updater recusar a atualização.
 *
 * A raiz (`package.json`) é a fonte. Este script propaga a versão, gera a seção
 * nova do `docs/CHANGELOG.md` e deixa o commit pronto:
 *
 *   node scripts/versao.mjs patch            # 3.1.0 → 3.1.1
 *   node scripts/versao.mjs minor            # 3.1.0 → 3.2.0
 *   node scripts/versao.mjs major            # 3.1.0 → 4.0.0
 *   node scripts/versao.mjs --versao 4.0.0   # número exato
 *   node scripts/versao.mjs patch --seco     # mostra o que mudaria, sem escrever
 *   node scripts/versao.mjs patch --sem-commit
 *
 * Tag e release continuam sendo decisão do dono: o script não cria nenhuma das
 * duas. Quem publica é o `release.yml`, a partir da tag.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Onde o changelog mora. Em `docs/` porque a raiz tem três `.md` e não ganha o quarto. */
export const CHANGELOG = "docs/CHANGELOG.md";

/** `x.y.z`, com pré-lançamento opcional (`4.0.0-beta.1`). */
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u;

/**
 * Os arquivos que carregam a versão do produto, e onde ela aparece em cada um.
 *
 * Cada padrão é ancorado no formato do arquivo de propósito: `"version"` solto
 * também casa com a versão de cada dependência, e trocar a versão do projeto
 * não pode mexer na versão de ninguém. `m` = multilinha, para o `^`.
 */
export const ALVOS = [
  { arquivo: "package.json", padroes: [/"version": "([^"]+)"/u] },
  // O lock repete a versão do próprio pacote em dois lugares: no topo e em `packages[""]`.
  {
    arquivo: "package-lock.json",
    padroes: [/^ {2}"version": "([^"]+)"/mu, /^ {6}"version": "([^"]+)"/mu],
  },
  { arquivo: "apps/web/package.json", padroes: [/"version": "([^"]+)"/u] },
  {
    arquivo: "apps/web/package-lock.json",
    padroes: [/^ {2}"version": "([^"]+)"/mu, /^ {6}"version": "([^"]+)"/mu],
  },
  { arquivo: "apps/desktop/package.json", padroes: [/"version": "([^"]+)"/u] },
  {
    arquivo: "apps/desktop/package-lock.json",
    padroes: [/^ {2}"version": "([^"]+)"/mu, /^ {6}"version": "([^"]+)"/mu],
  },
  { arquivo: "server/nest-api/package.json", padroes: [/"version": "([^"]+)"/u] },
  {
    arquivo: "server/nest-api/package-lock.json",
    padroes: [/^ {2}"version": "([^"]+)"/mu, /^ {6}"version": "([^"]+)"/mu],
  },
  { arquivo: "apps/desktop/bundle/tauri.conf.json", padroes: [/"version": "([^"]+)"/u] },
  { arquivo: "apps/desktop/bundle/Cargo.toml", padroes: [/^version = "([^"]+)"/mu] },
  // O `Cargo.lock` guarda a versão do crate do casco; os crates internos têm
  // versão própria (`0.1.0`) e não são a versão do produto.
  {
    arquivo: "apps/desktop/Cargo.lock",
    padroes: [/^name = "monitorboard"\nversion = "([^"]+)"/mu],
  },
];

/** A versão de um arquivo, na primeira ocorrência do padrão dele. */
export function lerDoArquivo(texto, padrao) {
  return padrao.exec(texto)?.[1] ?? null;
}

/**
 * A versão que vale: a do `package.json` da raiz.
 *
 * Arquivo ausente ou sem `version` é erro de repositório, não "versão zero":
 * um número inventado aqui vira versão errada em seis arquivos.
 */
export function lerVersao(raiz = RAIZ) {
  const caminho = join(raiz, "package.json");
  if (!existsSync(caminho)) throw new Error(`não achei ${caminho}`);
  const versao = lerDoArquivo(readFileSync(caminho, "utf8"), /"version": "([^"]+)"/u);
  if (!versao) throw new Error('o package.json da raiz não tem "version"');
  return versao;
}

/** O que cada arquivo declara hoje: `{ arquivo, versao }`, com `versao: null` se sumiu o padrão. */
export function versoesAtuais(raiz = RAIZ) {
  return ALVOS.map(({ arquivo, padroes }) => {
    const caminho = join(raiz, arquivo);
    if (!existsSync(caminho)) return { arquivo, versao: null };
    const texto = readFileSync(caminho, "utf8");
    const versoes = padroes.map((padrao) => lerDoArquivo(texto, padrao));
    // Um lock com as duas metades diferentes é divergência dentro do arquivo.
    const distintas = new Set(versoes.filter((v) => v !== null));
    return {
      arquivo,
      versao:
        distintas.size === 1
          ? [...distintas][0]
          : distintas.size === 0
            ? null
            : [...distintas].join(" / "),
    };
  });
}

/** Os arquivos que não estão na versão esperada (ou que perderam o padrão). */
export function divergentes(raiz = RAIZ, esperada = lerVersao(raiz)) {
  return versoesAtuais(raiz).filter(({ versao }) => versao !== esperada);
}

/** Sobe a versão no tipo pedido. `major` zera menor e correção, como manda o semver. */
export function proxima(versao, tipo) {
  const partes = /^(\d+)\.(\d+)\.(\d+)(?:-.*)?$/u.exec(versao);
  if (!partes) throw new Error(`"${versao}" não é uma versão x.y.z`);
  const [maior, menor, correcao] = partes.slice(1, 4).map(Number);
  if (tipo === "major") return `${maior + 1}.0.0`;
  if (tipo === "minor") return `${maior}.${menor + 1}.0`;
  if (tipo === "patch") return `${maior}.${menor}.${correcao + 1}`;
  throw new Error(`"${tipo}" não é patch, minor nem major`);
}

/**
 * Troca a versão em cada ponto que o padrão aponta.
 *
 * Se um padrão não casar, o arquivo mudou de forma e o script para em vez de
 * escrever metade: versão propagada pela metade é pior que versão velha.
 */
export function trocar(texto, padroes, nova) {
  let saida = texto;
  for (const padrao of padroes) {
    const achado = padrao.exec(saida);
    if (!achado) throw new Error(`o padrão ${padrao} não casou: o arquivo mudou de formato`);
    saida = saida.replace(padrao, achado[0].replace(achado[1], nova));
  }
  return saida;
}

/**
 * Aplica a versão em todos os alvos.
 *
 * `escrever: false` devolve o mesmo relatório sem tocar em arquivo — é o
 * `--seco`, e é o que o teste usa para não depender do repositório de verdade.
 */
export function aplicar(nova, { raiz = RAIZ, escrever = true } = {}) {
  if (!SEMVER.test(nova)) throw new Error(`"${nova}" não é uma versão x.y.z`);
  const mudancas = [];
  for (const { arquivo, padroes } of ALVOS) {
    const caminho = join(raiz, arquivo);
    if (!existsSync(caminho)) throw new Error(`não achei ${caminho}`);
    const texto = readFileSync(caminho, "utf8");
    const antes = lerDoArquivo(texto, padroes[0]);
    const depois = trocar(texto, padroes, nova);
    if (escrever) writeFileSync(caminho, depois);
    mudancas.push({ arquivo, de: antes, para: nova });
  }
  return mudancas;
}

/** Cabeçalho do `docs/CHANGELOG.md`: escrito uma vez, nunca regerado. */
export const CABECALHO_CHANGELOG = `# Changelog

Toda mudança que chega na \`main\`. A seção de cada versão é gerada por
\`npm run versao\` a partir dos títulos dos squash merges (veja
\`scripts/changelog.mjs\`): tipo, escopo, descrição e o link do PR.

A primeira seção entra na próxima versão. O histórico anterior a ela está no
\`git log\` — o changelog começa aqui.
`;

/**
 * Põe a seção nova logo abaixo do cabeçalho, mantendo as antigas na ordem.
 *
 * Changelog é lido de cima para baixo: a versão que acabou de sair é a primeira.
 */
export function inserirNoChangelog(atual, secao) {
  if (!atual) return `${CABECALHO_CHANGELOG}\n${secao}`;
  const corte = atual.indexOf("\n## ");
  if (corte < 0) return `${atual.trimEnd()}\n\n${secao}`;
  return `${atual.slice(0, corte)}\n\n${secao}${atual.slice(corte + 1)}`;
}

/** Último commit que mexeu no changelog: é o marco da versão anterior. */
function commitDoChangelog(raiz) {
  try {
    return (
      execFileSync("git", ["log", "-1", "--format=%H", "--", CHANGELOG], {
        cwd: raiz,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim() || null
    );
  } catch {
    return null;
  }
}

/** As notas da versão nova, do próprio histórico. */
export function gerarSecao(nova, { raiz = RAIZ } = {}) {
  const desde = commitDoChangelog(raiz);
  const args = ["scripts/changelog.mjs", "--versao", nova];
  if (desde) args.push("--desde", desde);
  return execFileSync(process.execPath, args, { cwd: raiz, encoding: "utf8" });
}

function principal() {
  const argv = process.argv.slice(2);
  const tem = (nome) => argv.includes(`--${nome}`);
  const valor = (nome) => {
    const i = argv.indexOf(`--${nome}`);
    return i >= 0 ? argv[i + 1] : null;
  };
  const tipo = argv.find((a) => ["patch", "minor", "major"].includes(a)) ?? null;
  const exata = valor("versao");
  const seco = tem("seco");
  const semCommit = tem("sem-commit");

  if (!tipo && !exata) {
    console.error("uso: node scripts/versao.mjs patch|minor|major [--seco] [--sem-commit]");
    console.error("     node scripts/versao.mjs --versao 4.0.0 [--seco] [--sem-commit]");
    process.exit(2);
  }

  const atual = lerVersao();
  const nova = exata ?? proxima(atual, tipo);
  if (!SEMVER.test(nova)) {
    console.error(`"${nova}" não é uma versão x.y.z`);
    process.exit(2);
  }

  const antes = divergentes();
  if (antes.length) {
    console.log(
      `Antes de subir: ${antes.length} arquivo(s) fora da ${atual} (a propagação corrige).`,
    );
    for (const { arquivo, versao } of antes) console.log(`  ${arquivo}: ${versao ?? "sem versão"}`);
  }

  const mudancas = aplicar(nova, { escrever: !seco });
  console.log(`${seco ? "[seco] " : ""}versão ${atual} → ${nova} em ${mudancas.length} arquivo(s)`);
  for (const { arquivo } of mudancas) console.log(`  ${arquivo}`);

  const caminhoChangelog = join(RAIZ, CHANGELOG);
  const atualChangelog = existsSync(caminhoChangelog) ? readFileSync(caminhoChangelog, "utf8") : "";
  const secao = gerarSecao(nova);
  const novoChangelog = inserirNoChangelog(atualChangelog, secao);
  if (seco) {
    console.log("\n[seco] seção que entraria no CHANGELOG.md:\n");
    process.stdout.write(secao);
    return;
  }
  writeFileSync(caminhoChangelog, novoChangelog);
  console.log(`${CHANGELOG}: seção ${nova} no topo`);

  if (semCommit) {
    console.log("--sem-commit: nada commitado. Os arquivos estão escritos.");
    return;
  }

  const arquivos = [...mudancas.map((m) => m.arquivo), CHANGELOG];
  execFileSync("git", ["add", "--", ...arquivos], { cwd: RAIZ });
  execFileSync("git", ["commit", "-m", `🏷️ chore(release): versão ${nova}`], {
    cwd: RAIZ,
    stdio: "inherit",
  });
  console.log(`commit criado: 🏷️ chore(release): versão ${nova}`);
  console.log("tag e release continuam com você: o script não cria nenhuma das duas.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
