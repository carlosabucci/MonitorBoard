import { useCallback, useRef } from "react";
import { useRovingTabIndex } from "@monitorboard/a11y";
import { Badge } from "../Badge";
import "./tabs.css";

export type Aba = {
  value: string;
  label: string;
  /** Contador à direita do rótulo. Vira `Badge` sm. */
  count?: number;
  desabilitada?: boolean;
};

export type TabsProps = {
  /** Aba ativa. Controlado de fora: aba não guarda estado próprio. */
  value: string;
  onValueChange: (v: string) => void;
  tabs: Aba[];
  variant?: "underline" | "pill";
  /** Nome do conjunto de abas para leitor de tela. */
  rotulo?: string;
};

/**
 * Abas do design aprovado.
 *
 * Controlado de propósito: quem guarda a aba ativa é a tela. Aba com estado
 * próprio é como duas listas acabam mostrando coisas diferentes na mesma tela.
 *
 * Teclado pelo `useRovingTabIndex` do `@monitorboard/a11y`: um ponto de
 * tabulação por conjunto, setas andando entre as abas, Home/End nas pontas — a
 * mesma regra de menu e barra de ferramentas, num lugar só. As abas desabilitadas
 * ficam fora da rotação.
 *
 * Com muitas abas, a faixa rola na horizontal em vez de quebrar linha.
 */
export function Tabs({ value, onValueChange, tabs, variant = "underline", rotulo }: TabsProps) {
  const habilitadas = tabs.filter((t) => !t.desabilitada);
  const indiceAtivo = Math.max(0, habilitadas.findIndex((t) => t.value === value));
  const faixaRef = useRef<HTMLDivElement>(null);

  const { propsDoItem, onKeyDown } = useRovingTabIndex({
    total: habilitadas.length,
    orientacao: "horizontal",
  });

  const irPara = useCallback(
    (destino: number) => {
      const alvo = habilitadas[destino];
      if (alvo) onValueChange(alvo.value);
    },
    [habilitadas, onValueChange],
  );

  return (
    <div
      ref={faixaRef}
      className={["mb-tabs", `mb-tabs--${variant}`].join(" ")}
      role="tablist"
      aria-label={rotulo}
      onKeyDown={(e) => {
        onKeyDown(e);
        // A rotação move o foco; a seleção acompanha a seta, como em aba de verdade.
        if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Home" || e.key === "End") {
          const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          const destino = e.key === "Home" ? 0 : e.key === "End" ? habilitadas.length - 1 : indiceAtivo + passo;
          const normalizado = (destino + habilitadas.length) % habilitadas.length;
          irPara(normalizado);
        }
      }}
    >
      {tabs.map((aba) => {
        const ativa = aba.value === value;
        const posicao = habilitadas.findIndex((t) => t.value === aba.value);
        const props = posicao >= 0 ? propsDoItem(posicao) : { tabIndex: -1 };
        return (
          <button
            key={aba.value}
            type="button"
            role="tab"
            aria-selected={ativa}
            disabled={aba.desabilitada}
            className={["mb-tabs__aba", ativa ? "mb-tabs__aba--ativa" : ""].filter(Boolean).join(" ")}
            onClick={() => onValueChange(aba.value)}
            {...props}
          >
            <span className="mb-tabs__label">{aba.label}</span>
            {aba.count !== undefined ? (
              <Badge tamanho="sm" tom="neutral">
                {aba.count}
              </Badge>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
