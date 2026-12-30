#!/usr/bin/env node
/**
 * Regras de camada e anatomia do frontend — ADR 0009, ADR 0010, ADR 0011.
 *
 * Um ADR que ninguém confere é um comentário de revisão. Este script transforma
 * as decisões em gate: ele lê a árvore, aplica as regras e diz quais arquivos
 * violam qual regra.
 *
 * Rampa (a mesma da #219 e da #168): regra já zerada no repositório entra como
 * `gate` e reprova o PR; regra com dívida entra como `relatorio` — conta, mostra
 * os arquivos e não reprova — e vira gate no PR que a zera. Gate sobre dívida
 * conhecida só deixa a fila vermelha para quem não tem culpa.
 *
 * Uso:
 *   node scripts/check-structure.mjs               # gates + relatórios
 *   node scripts/check-structure.mjs --detalhado   # lista todas as ocorrências
 *   node scripts/check-structure.mjs --estrito     # toda regra vira gate
 *   node scripts/check-structure.mjs --json        # saída para máquina
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { avaliar as avaliarRegras, formatarRegras, rodarCli } from "./estrutura-relatorio.mjs";

/** Pasta de build e de dependência: não são código do repositório. */
const IGNORADOS = new Set([
  "node_modules",
  "dist",
  "coverage",
  ".git",
  "target",
  "test-results",
  "playwright-report",
  "storybook-static",
  "gen",
]);

/** Camadas declaradas no ADR 0009, e o que pode ficar solto na entrada do src. */
export const CAMADAS = new Set(["platform", "lib", "features", "components", "pages", "assets"]);
export const ARQUIVOS_DO_SRC = new Set(["main.tsx", "App.tsx", "App.css", "vite-env.d.ts"]);

/** A raiz do repositório só tem o que está aqui (ADR 0009, regra da lista branca). */
export const RAIZ_PERMITIDA = {
  // `.devcontainer` fica na raiz porque o VS Code e o Codespaces só olham ali (#873).
  pastas: new Set(["apps", "packages", "server", "docs", "scripts", ".github", ".git", ".devcontainer"]),
  arquivos: new Set([
    ".gitattributes",
    ".gitignore",
    ".gitleaks.toml",
    ".nvmrc",
    "lefthook.yml",
    "biome.json",
    "package.json",
    "package-lock.json",
    "sonar-project.properties",
    "LICENSE",
    "README.md",
    "CONTRIBUTING.md",
    "CLAUDE.md",
  ]),
};

export const ehTeste = (caminho) =>
  /\.(test|spec)\.[jt]sx?$/.test(caminho) || caminho.endsWith(".test-d.ts");

/** Arquivos do projeto, caminho relativo com "/" e sem pasta ignorada. */
export function listarArquivos(raiz) {
  const saida = [];
  const andar = (dir) => {
    if (!existsSync(dir)) return;
    for (const nome of readdirSync(dir)) {
      if (IGNORADOS.has(nome)) continue;
      const caminho = join(dir, nome);
      if (statSync(caminho).isDirectory()) andar(caminho);
      else saida.push(relative(raiz, caminho).split(sep).join("/"));
    }
  };
  andar(raiz);
  return saida;
}

/** Números de linha em que a regex casa, uma por linha de texto. */
export function linhasQueCasam(texto, regex) {
  const linhas = [];
  for (const [i, linha] of texto.split("\n").entries()) if (regex.test(linha)) linhas.push(i + 1);
  return linhas;
}

/**
 * Onde mora a UI: `apps/web` depois do ADR 0011, `apps/desktop` antes dele.
 * Detectar em vez de fixar deixa a fatia 5 (o `git mv`) não precisar mexer aqui.
 */
export function projetoDoApp(raiz) {
  if (existsSync(join(raiz, "apps/web/src"))) return "apps/web";
  return "apps/desktop";
}

const R = (id, titulo, gate, verificar) => ({ id, titulo, gate, verificar });

export const REGRAS = [
  R("R1", "API nativa (Tauri) só em src/platform/", true, (c) => {
    const saida = [];
    for (const f of c.arquivosDoApp) {
      if (!/\.(ts|tsx)$/.test(f) || !f.startsWith("src/") || f.includes("src/platform/")) continue;
      for (const linha of linhasQueCasam(c.lerDoApp(f), /@tauri-apps\//))
        saida.push({ arquivo: f, linha });
    }
    return saida;
  }),
  R("R2", "components/ não importa features/ nem pages/", true, (c) => {
    const saida = [];
    for (const f of c.arquivosDoApp) {
      if (!f.includes("src/components/")) continue;
      for (const linha of linhasQueCasam(c.lerDoApp(f), /from\s+["'][^"']*(features|pages)\//)) {
        saida.push({ arquivo: f, linha });
      }
    }
    return saida;
  }),
  R("R3", "pages/ não importa pages/", true, (c) => {
    const saida = [];
    for (const f of c.arquivosDoApp) {
      if (!f.includes("src/pages/")) continue;
      for (const linha of linhasQueCasam(c.lerDoApp(f), /from\s+["'][^"']*\/pages\//))
        saida.push({ arquivo: f, linha });
    }
    return saida;
  }),
  R("R4", "src/lib/ é puro: sem node:, sem Tauri, sem fetch", true, (c) => {
    const saida = [];
    for (const f of c.arquivosDoApp) {
      if (!f.includes("src/lib/") || !/\.(ts|tsx)$/.test(f)) continue;
      const texto = c.lerDoApp(f);
      for (const padrao of [/from\s+["']node:/, /@tauri-apps\//, /(?<![\w.])fetch\s*\(/]) {
        for (const linha of linhasQueCasam(texto, padrao)) saida.push({ arquivo: f, linha });
      }
    }
    return saida;
  }),
  R("R5", "features/ não importa pages/", true, (c) => {
    const saida = [];
    for (const f of c.arquivosDoApp) {
      if (!f.includes("src/features/")) continue;
      for (const linha of linhasQueCasam(c.lerDoApp(f), /from\s+["'][^"']*\/pages\//))
        saida.push({ arquivo: f, linha });
    }
    return saida;
  }),
  R("R6", "@monitorboard/mocks só em main.tsx e em teste", false, (c) => {
    const saida = [];
    for (const f of c.arquivosDoApp) {
      if (!/\.(ts|tsx)$/.test(f)) continue;
      if (f === "src/main.tsx" || ehTeste(f)) continue;
      for (const linha of linhasQueCasam(
        c.lerDoApp(f),
        /@monitorboard\/mocks|from\s+["'][^"']*mocks["']/,
      )) {
        saida.push({ arquivo: f, linha });
      }
    }
    return saida;
  }),
  R("R7", "pacote só pelo alias @monitorboard/*, nunca por caminho relativo", false, (c) => {
    const saida = [];
    // Só o código do app: é no vite.config/tsconfig que o caminho do pacote é
    // declarado de propósito, e ele é a exceção que a regra existe para ter.
    for (const f of c.arquivosDoApp) {
      if (!f.startsWith("src/") || !/\.(ts|tsx|mjs)$/.test(f)) continue;
      for (const linha of linhasQueCasam(c.lerDoApp(f), /["'][^"']*packages\//))
        saida.push({ arquivo: f, linha });
    }
    return saida;
  }),
  R("R8", "pacote não importa código do app (fronteira de mão única)", true, (c) => {
    const saida = [];
    for (const f of c.arquivosDePacote) {
      if (!/\.(ts|tsx)$/.test(f)) continue;
      for (const linha of linhasQueCasam(c.lerDoPacote(f), /from\s+["'][^"']*(apps\/|@\/)/))
        saida.push({ arquivo: f, linha });
    }
    return saida;
  }),
  R("R9", "src/ só tem as camadas declaradas", false, (c) => {
    const saida = [];
    const src = join(c.raiz, c.app, "src");
    if (!existsSync(src)) return saida;
    for (const nome of readdirSync(src)) {
      const caminho = join(src, nome);
      const ehPasta = statSync(caminho).isDirectory();
      if (ehPasta && !CAMADAS.has(nome)) saida.push({ arquivo: `src/${nome}/`, linha: 0 });
      if (!ehPasta && !ARQUIVOS_DO_SRC.has(nome)) saida.push({ arquivo: `src/${nome}`, linha: 0 });
    }
    return saida;
  }),
  R("R10", "raiz só com o que está na lista branca", true, (c) => {
    const saida = [];
    for (const nome of readdirSync(c.raiz)) {
      if (IGNORADOS.has(nome)) continue;
      const ehPasta = statSync(join(c.raiz, nome)).isDirectory();
      const permitido = ehPasta ? RAIZ_PERMITIDA.pastas : RAIZ_PERMITIDA.arquivos;
      if (!permitido.has(nome)) saida.push({ arquivo: ehPasta ? `${nome}/` : nome, linha: 0 });
    }
    return saida;
  }),
  R("R11", "crates/domain é Rust puro, sem I/O (ADR 0010)", true, (c) => {
    const saida = [];
    for (const f of c.arquivosDoCasco) {
      if (!f.endsWith(".rs") || !f.includes("crates/domain/")) continue;
      for (const linha of linhasQueCasam(
        c.lerDoCasco(f),
        /\b(tauri|rusqlite|keyring|reqwest|sqlx)::|use\s+(tauri|rusqlite|keyring|reqwest|sqlx)\b/,
      )) {
        saida.push({ arquivo: f, linha });
      }
    }
    return saida;
  }),
  R("R12", "arquivo com cara de segredo nunca entra no repositório", true, (c) => {
    const saida = [];
    for (const f of c.arquivos) {
      const base = f.split("/").pop() ?? "";
      // `.env.example` não tem segredo: é o contrato das variáveis, versionado de propósito.
      if (/\.(example|sample|template)$/.test(base)) continue;
      if (
        /^\.env(\.|$)/.test(base) ||
        /\.(pem|key|p12)$/.test(base) ||
        /^id_(rsa|ed25519)/.test(base)
      ) {
        saida.push({ arquivo: f, linha: 0 });
      }
    }
    return saida;
  }),
];

/** Lê a árvore uma vez e roda todas as regras. */
export function analisar(raiz = ".", { estrito = false } = {}) {
  const app = projetoDoApp(raiz);
  const arquivos = listarArquivos(raiz);
  const cache = new Map();
  const ler = (f) => {
    if (!cache.has(f)) cache.set(f, readFileSync(join(raiz, f), "utf8"));
    return cache.get(f);
  };
  const contexto = {
    raiz,
    app,
    arquivos,
    arquivosDoApp: arquivos
      .filter((f) => f.startsWith(`${app}/`))
      .map((f) => f.slice(app.length + 1)),
    arquivosDePacote: arquivos.filter((f) => f.startsWith("packages/")),
    arquivosDoCasco: arquivos
      .filter((f) => f.startsWith(`${app}/`))
      .map((f) => f.slice(app.length + 1)),
    lerDoApp: (f) => ler(`${app}/${f}`),
    lerDoPacote: (f) => ler(f),
    lerDoCasco: (f) => ler(`${app}/${f}`),
  };
  const regras = REGRAS.map((regra) => ({
    id: regra.id,
    titulo: regra.titulo,
    gate: estrito ? true : regra.gate,
    violacoes: regra.verificar(contexto),
  }));
  return { app, regras };
}

/** O relatório: `formatar` e `avaliar` vêm do módulo comum, com o título deste gate. */
export const formatar = (resultado, opcoes = {}) =>
  formatarRegras(resultado.regras, { titulo: `estrutura (${resultado.app})`, ...opcoes });

export const avaliar = (resultado) => avaliarRegras(resultado.regras);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await rodarCli({
    analisar: (raiz, { estrito } = {}) => analisar(raiz, { estrito }),
    titulo: "estrutura",
    mensagemOk: "ok: nenhuma regra de gate violada (regra de dívida é relatório).",
  });
}
