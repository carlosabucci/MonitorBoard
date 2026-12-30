/**
 * O atualizador, atrás da fronteira nativa (regra 1 do ADR 0009).
 *
 * O estado e o ciclo de vida ficam no hook (`hooks/useUpdater.ts`); aqui ficam
 * só as quatro chamadas ao casco. Fora do Tauri não existe runtime de app:
 * `listen` e `getVersion` estouram com `transformCallback` indefinido e derrubam
 * a tela inteira, então cada função checa `emTauri` antes.
 */
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { emTauri } from "./tauri";

export type { Update };

/** A atualização disponível, ou `null` quando não há (ou não há casco). */
export async function verificarAtualizacao(): Promise<Update | null> {
  if (!emTauri) return null;
  const update = await check();
  return update?.available ? update : null;
}

/** Baixa, instala e reinicia o app na versão nova. */
export async function instalarAtualizacao(update: Update): Promise<void> {
  await update.downloadAndInstall();
  await relaunch();
}

/** A versão que está rodando, para a tela de preferências. */
export async function versaoAtual(): Promise<string> {
  return getVersion();
}

/** O menu da bandeja manda `check-updates`; devolve a função que desinscreve. */
export async function aoPedirVerificacao(ouvinte: () => void): Promise<() => void> {
  const desinscrever = await listen("check-updates", () => ouvinte());
  return desinscrever;
}
