#!/usr/bin/env node
/**
 * Roda só os testes que têm a ver com o que está indo no push (#874).
 *
 * O hook de pre-push recebe os arquivos do push, e o vitest sabe achar os testes
 * relacionados a partir deles (`vitest related`). Assim o hook pega o que
 * quebrou sem rodar a suíte inteira, que é o que faz alguém usar `--no-verify`.
 */
import { spawnSync } from "node:child_process";
import { relative, resolve } from "node:path";

const RAIZ = resolve(import.meta.dirname, "..");
const APP = resolve(RAIZ, "apps/web");

/** Só o que o app testa: caminho relativo a `apps/web`, ou nada. */
export function doApp(arquivos, raiz = RAIZ) {
  const app = resolve(raiz, "apps/web");
  return arquivos
    .map((arquivo) => relative(app, resolve(raiz, arquivo)).split("\\").join("/"))
    .filter((rel) => rel && !rel.startsWith(".."));
}

function principal() {
  const arquivos = doApp(process.argv.slice(2));
  if (arquivos.length === 0) {
    console.log("Nada do app mudou neste push: sem teste para rodar.");
    return;
  }

  const resultado = spawnSync("npx", ["vitest", "related", "--run", ...arquivos], {
    cwd: APP,
    stdio: "inherit",
  });

  if (resultado.error) {
    console.error("Não consegui rodar o vitest:", resultado.error.message);
    process.exit(1);
  }
  process.exit(resultado.status ?? 1);
}

if (process.argv[1]?.endsWith("testes-relacionados.mjs")) principal();
