/**
 * As chamadas nativas do casco — e só elas.
 *
 * Regra 1 do ADR 0009: nenhum arquivo fora de `src/platform/` importa
 * `@tauri-apps/*`. Assim a tela pode ser testada no jsdom sem a janela nativa, e
 * um import errado é lint, não bug em produção. Fora do Tauri (navegador,
 * `npm run dev:mock`, print) cada função degrada em silêncio.
 */

/** O app está dentro do Tauri? No navegador não existe runtime nativo. */
export const emTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type AcaoJanela = "minimize" | "toggleMaximize" | "close";

/**
 * Controles da janela. A janela do app não tem barra do sistema
 * (`decorations: false`), então arrastar, minimizar, maximizar e fechar são
 * responsabilidade da casca.
 */
export async function acaoJanela(acao: AcaoJanela): Promise<void> {
  if (!emTauri) return;
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const janela = getCurrentWindow();
    if (acao === "minimize") await janela.minimize();
    else if (acao === "toggleMaximize") await janela.toggleMaximize();
    else await janela.close();
  } catch {
    /* fora do Tauri: nada a fazer */
  }
}

/**
 * Salva o CSV pelo diálogo nativo do Rust. Devolve o caminho que o diálogo
 * escolheu (a pessoa pode renomear), ou `null` quando não há casco.
 */
export async function salvarArquivo(nome: string, conteudo: string): Promise<string | null> {
  if (!emTauri) return null;
  const { invoke } = await import("@tauri-apps/api/core");
  // O caminho volta do Rust, e não o nome pedido: o diálogo deixa a pessoa
  // renomear, e o aviso na tela tem de falar do arquivo que existe.
  return await invoke<string | null>("salvar_csv", { nome, conteudo });
}

/** Abre o DevTools da janela (F12). Só existe dentro do casco. */
export async function abrirDevtools(): Promise<void> {
  if (!emTauri) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("open_devtools");
}
