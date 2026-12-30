#!/usr/bin/env node
/**
 * O updater aponta para o GitHub Releases — e continua apontando (#876).
 *
 * A atualização do app é a peça que, quando quebra, deixa todo mundo preso numa
 * versão sem saber por quê: o Tauri lê um manifesto, confere a assinatura e
 * recusa o que não bate. Este script é o gate que impede a volta ao caminho
 * antigo (manifesto servido pela API no Render) sem ninguém decidir isso.
 *
 * O que ele confere:
 *   1. `tauri.conf.json` aponta para o `latest.json` do GitHub Releases;
 *   2. a chave pública de assinatura está lá e tem tamanho de chave;
 *   3. o `release.yml` publica `latest.json` e os binários — sem isso o app
 *      procura um manifesto que nunca aparece;
 *   4. relatório: os `.zip` da transição antiga continuam no repositório, com a
 *      data em que devem sair (depois da última release pelo caminho antigo).
 *
 * Uso:
 *   node scripts/check-updater.mjs
 *   node scripts/check-updater.mjs --json
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CONF = join(RAIZ, "apps/desktop/bundle/tauri.conf.json");
const RELEASE = join(RAIZ, ".github/workflows/release.yml");
const TRANSICAO = join(RAIZ, "server/nest-api/src/modules/updates/releases");

/** O endereço do manifesto: é o que o app instalado vai procurar. */
export const ENDPOINT_ESPERADO =
  "https://github.com/carlosabucci/MonitorBoard/releases/latest/download/latest.json";

/**
 * O que o workflow precisa publicar para o updater funcionar.
 *
 * São três peças e as três importam: o manifesto (o que o app lê), a assinatura
 * (sem ela o app recusa a atualização) e o binário (o que a assinatura cobre).
 */
export const PUBLICACOES = ["latest.json", ".sig", "nsis"];

/** A chave pública do Tauri tem 200+ caracteres em base64; menos que isso é resto de exemplo. */
export const TAMANHO_MINIMO_CHAVE = 100;

/** As checagens puras, para o teste não precisar do repositório. */
export function conferir({ conf, release }) {
  const achados = [];
  const updater = conf?.plugins?.updater ?? {};
  const endpoints = Array.isArray(updater.endpoints) ? updater.endpoints : [];

  if (!endpoints.includes(ENDPOINT_ESPERADO)) {
    achados.push({
      regra: "endpoint",
      ok: false,
      detalhe: `o updater não aponta para ${ENDPOINT_ESPERADO} (tem: ${endpoints.join(", ") || "nada"})`,
    });
  } else {
    achados.push({ regra: "endpoint", ok: true, detalhe: "aponta para o latest.json do GitHub Releases" });
  }

  const chave = updater.pubkey ?? "";
  const chaveOk = chave.length >= TAMANHO_MINIMO_CHAVE;
  achados.push({
    regra: "chave",
    ok: chaveOk,
    detalhe: chaveOk ? `chave pública com ${chave.length} caracteres` : "chave pública ausente ou curta demais",
  });

  for (const peca of PUBLICACOES) {
    const publica = release.includes(peca);
    achados.push({
      regra: `release:${peca}`,
      ok: publica,
      detalhe: publica ? `o workflow publica ${peca}` : `o workflow não menciona ${peca}`,
    });
  }

  return achados;
}

/** Os binários da transição: relatório, não gate — eles saem depois da última release antiga. */
export function transicao(caminho = TRANSICAO, ler = readdirSync) {
  if (!existsSync(caminho)) return [];
  return ler(caminho).filter((nome) => nome.endsWith(".zip"));
}

function principal() {
  const conf = JSON.parse(readFileSync(CONF, "utf8"));
  const release = readFileSync(RELEASE, "utf8");
  const achados = conferir({ conf, release });
  const zips = transicao();

  if (process.argv.includes("--json")) {
    process.stdout.write(`${JSON.stringify({ achados, transicao: zips }, null, 2)}\n`);
  } else {
    for (const achado of achados) console.log(`${achado.ok ? "ok  " : "FALHA"} ${achado.regra}: ${achado.detalhe}`);
    if (zips.length > 0) {
      console.log(
        `\nrelatório: ${zips.length} binário(s) da transição ainda no repositório (${zips.join(", ")}). ` +
          "Saem depois da última release publicada pelo caminho antigo (#876).",
      );
    }
  }

  if (achados.some((achado) => !achado.ok)) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
