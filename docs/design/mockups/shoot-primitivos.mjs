#!/usr/bin/env node
/**
 * Print de cada primitivo do catálogo, nos dois temas (#185).
 *
 * O catálogo do ui-kit vive em `#/ui` (ver `apps/desktop/src/main.tsx`) e já
 * aceita o tema pela URL: `#/ui?tema=escuro`. O que este script faz é abrir o
 * catálogo uma vez por tema e recortar cada `<section>` — cada uma é um
 * primitivo — em `docs/design/screenshots/primitivos/<slug>-<tema>.png`.
 *
 * Como rodar, da raiz do repositório:
 *
 *   cd apps/desktop && VITE_MOCKS=1 npx vite --port 5199 --strictPort &
 *   npm i playwright-core        # uma vez, fora do app: não é dependência do produto
 *   BASE=http://localhost:5199 DEST=../../docs/design/screenshots/primitivos \
 *     node ../../docs/design/mockups/shoot-primitivos.mjs
 *
 * Usa o Chrome instalado (`channel: "chrome"`), sem baixar navegador. Página
 * nova por tema de propósito: trocar só o hash não remonta o catálogo, e o print
 * escuro sairia igual ao claro.
 */
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE ?? "http://localhost:5199";
const DEST = process.env.DEST;
if (!DEST) {
  console.error("Defina DEST com a pasta de saída (docs/design/screenshots/primitivos).");
  process.exit(1);
}
fs.mkdirSync(DEST, { recursive: true });

const slug = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/·/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const browser = await chromium.launch({ channel: "chrome", args: ["--no-sandbox", "--no-proxy-server"] });
const saida = [];

for (const tema of ["claro", "escuro"]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 });
  await page.goto(`${BASE}/#/ui?tema=${tema}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("h2", { timeout: 30000 });
  await page.waitForTimeout(500);

  for (const secao of await page.$$("section")) {
    const titulo = (await secao.$eval("h2", (h) => h.textContent ?? "").catch(() => "")).trim();
    if (!titulo) continue;
    const nome = `${slug(titulo)}-${tema}.png`;
    await secao.screenshot({ path: path.join(DEST, nome) });
    saida.push(nome);
  }
  await page.close();
}

await browser.close();
console.log(`prints: ${saida.length} em ${DEST}`);
