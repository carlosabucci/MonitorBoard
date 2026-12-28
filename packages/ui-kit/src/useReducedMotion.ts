import { useEffect, useState } from "react";

/**
 * Preferência de movimento reduzido do sistema (`prefers-reduced-motion`).
 *
 * O CSS já resolve tudo que é animação declarada em folha de estilo: `base.css`
 * zera duração e atraso de `.mb-ui *` quando a preferência está ativa, e cada
 * componente que anima repete a regra no próprio arquivo. Este hook existe para
 * o outro lado: o movimento que não é CSS, feito em JavaScript — contagem de
 * número subindo, gráfico se desenhando, `element.animate()`.
 *
 * Quem escreve esse tipo de movimento pergunta ao hook e, com `true`, desenha o
 * valor final direto, sem quadros intermediários.
 *
 * A leitura inicial é síncrona (`useState` com função), então o primeiro quadro
 * já sai certo: não existe o caso de animar uma vez antes de descobrir que o
 * usuário pediu menos movimento.
 */
const CONSULTA = "(prefers-reduced-motion: reduce)";

function suportaMatchMedia(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function";
}

function lerPreferencia(): boolean {
  if (!suportaMatchMedia()) return false;
  return window.matchMedia(CONSULTA).matches;
}

export function useReducedMotion(): boolean {
  const [reduzido, setReduzido] = useState<boolean>(lerPreferencia);

  useEffect(() => {
    if (!suportaMatchMedia()) return;
    const consulta = window.matchMedia(CONSULTA);
    // Ressincroniza: a preferência pode ter mudado entre o render e o efeito.
    setReduzido(consulta.matches);
    const aoMudar = (evento: MediaQueryListEvent) => setReduzido(evento.matches);
    consulta.addEventListener("change", aoMudar);
    return () => consulta.removeEventListener("change", aoMudar);
  }, []);

  return reduzido;
}
