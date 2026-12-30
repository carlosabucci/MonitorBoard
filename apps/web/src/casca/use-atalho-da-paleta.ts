import { useEffect } from "react";

/**
 * O atalho da paleta: Ctrl+K, e Cmd+K no macOS (#869).
 *
 * `key.toLowerCase()` cobre o "K" com Shift e o teclado que manda "k". O
 * `preventDefault` importa: sem ele o navegador abre a busca própria dele e a
 * paleta nunca aparece.
 */
export function useAtalhoDaPaleta(aoAbrir: () => void, ativo = true): void {
  useEffect(() => {
    if (!ativo) return;

    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key.toLowerCase() !== "k") return;
      if (!evento.ctrlKey && !evento.metaKey) return;
      if (evento.altKey) return;

      evento.preventDefault();
      aoAbrir();
    };

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aoAbrir, ativo]);
}
