import { useEffect, useState } from "react";

const CONSULTA = "(prefers-reduced-motion: reduce)";

/**
 * Diz se o sistema pediu menos movimento.
 *
 * A regra do design aprovado é que animação é tempero, não requisito: com
 * movimento reduzido ligado, transição vira troca imediata de estado — o layout
 * não muda, só o tempo. Quem anima deve consultar isso em vez de repetir a
 * media query em cada arquivo.
 */
export function useReducedMotion(): boolean {
  const [reduzido, setReduzido] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia(CONSULTA).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const consulta = window.matchMedia(CONSULTA);
    const aoMudar = (e: MediaQueryListEvent) => setReduzido(e.matches);
    consulta.addEventListener("change", aoMudar);
    setReduzido(consulta.matches);
    return () => consulta.removeEventListener("change", aoMudar);
  }, []);

  return reduzido;
}
