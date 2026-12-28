import { useCallback, useRef, useState, type KeyboardEvent } from "react";

export type OpcoesRoving = {
  /** Quantos itens a lista tem. */
  total: number;
  /** `vertical` usa ↑/↓, `horizontal` usa ←/→. */
  orientacao?: "vertical" | "horizontal";
  /** Com `false`, a seta para no primeiro e no último item. */
  circular?: boolean;
};

export type RovingTabIndex = {
  indice: number;
  setIndice: (i: number) => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  /** Props de tabulação/foco do item `i`. O resto (role, conteúdo) é de quem usa. */
  propsDoItem: (i: number) => {
    ref: (el: HTMLElement | null) => void;
    tabIndex: number;
    onFocus: () => void;
  };
};

/**
 * Navegação por teclado de uma lista de itens com um único ponto de tabulação.
 *
 * Menu, abas, barra de ferramentas e lista de cartões compartilham a mesma
 * regra: Tab entra na lista uma vez só, as setas andam entre os itens, Home e
 * End vão para as pontas. Sem isso cada tela reimplementa — e metade esquece o
 * `tabIndex={-1}` dos itens inativos, então o Tab vira uma maratona.
 */
export function useRovingTabIndex({
  total,
  orientacao = "vertical",
  circular = true,
}: OpcoesRoving): RovingTabIndex {
  const [indice, setIndiceBruto] = useState(0);
  // O elemento de cada item: sem isso a seta muda o `tabIndex` mas o foco fica
  // onde estava, e a lista "navega" sem o teclado sair do lugar.
  const itens = useRef<Array<HTMLElement | null>>([]);

  const irPara = useCallback((i: number) => {
    setIndiceBruto(i);
    itens.current[i]?.focus();
  }, []);

  const setIndice = useCallback(
    (i: number) => {
      if (total <= 0) return;
      setIndiceBruto(Math.min(Math.max(i, 0), total - 1));
    },
    [total],
  );

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      if (total <= 0) return;
      const proxima = orientacao === "vertical" ? "ArrowDown" : "ArrowRight";
      const anterior = orientacao === "vertical" ? "ArrowUp" : "ArrowLeft";

      if (e.key === proxima) {
        e.preventDefault();
        irPara(indice + 1 >= total ? (circular ? 0 : total - 1) : indice + 1);
      } else if (e.key === anterior) {
        e.preventDefault();
        irPara(indice - 1 < 0 ? (circular ? total - 1 : 0) : indice - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        irPara(0);
      } else if (e.key === "End") {
        e.preventDefault();
        irPara(total - 1);
      }
    },
    [total, orientacao, circular, indice, irPara],
  );

  const propsDoItem = useCallback(
    (i: number) => ({
      ref: (el: HTMLElement | null) => {
        itens.current[i] = el;
      },
      tabIndex: i === indice ? 0 : -1,
      onFocus: () => setIndiceBruto(i),
    }),
    [indice],
  );

  return { indice, setIndice, onKeyDown, propsDoItem };
}
