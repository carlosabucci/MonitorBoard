import { useRovingTabIndex } from "@monitorboard/a11y";
import { useCallback, useEffect, useRef, useState } from "react";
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

/** Para onde a faixa ainda pode rolar — é o que decide se a borda desbota. */
type Rolagem = "nenhuma" | "inicio" | "meio" | "fim";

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
 * Com muitas abas, a faixa rola na horizontal em vez de quebrar linha, e a
 * borda que ainda tem conteúdo para mostrar desbota — sem isso a última aba
 * visível parece cortada por um erro de layout.
 */
export function Tabs({ value, onValueChange, tabs, variant = "underline", rotulo }: TabsProps) {
  const habilitadas = tabs.filter((t) => !t.desabilitada);
  const indiceAtivo = Math.max(
    0,
    habilitadas.findIndex((t) => t.value === value),
  );
  const faixaRef = useRef<HTMLDivElement>(null);
  const [rolagem, setRolagem] = useState<Rolagem>("nenhuma");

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

  const medirRolagem = useCallback(() => {
    const faixa = faixaRef.current;
    if (!faixa) return;
    const excesso = faixa.scrollWidth - faixa.clientWidth;
    if (excesso <= 1) {
      setRolagem("nenhuma");
      return;
    }
    const noInicio = faixa.scrollLeft <= 1;
    const noFim = faixa.scrollLeft >= excesso - 1;
    setRolagem(noInicio ? "inicio" : noFim ? "fim" : "meio");
  }, []);

  // A faixa muda de largura quando ganha aba: mede de novo.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tabs.length` é o gatilho da medição
  useEffect(() => {
    medirRolagem();
  }, [medirRolagem, tabs.length]);

  // Aba ativa fora da área visível (troca por seta ou por código) entra na tela.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a aba ativa mudou de lugar na faixa
  useEffect(() => {
    const ativa = faixaRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    ativa?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [value]);

  return (
    <div className="mb-tabs-caixa" data-rolagem={rolagem}>
      <div
        ref={faixaRef}
        className={["mb-tabs", `mb-tabs--${variant}`].join(" ")}
        role="tablist"
        aria-label={rotulo}
        onScroll={medirRolagem}
        onKeyDown={(e) => {
          onKeyDown(e);
          // A rotação move o foco; a seleção acompanha a seta, como em aba de verdade.
          if (
            e.key === "ArrowRight" ||
            e.key === "ArrowLeft" ||
            e.key === "Home" ||
            e.key === "End"
          ) {
            const passo = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            const destino =
              e.key === "Home" ? 0 : e.key === "End" ? habilitadas.length - 1 : indiceAtivo + passo;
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
              className={["mb-tabs__aba", ativa ? "mb-tabs__aba--ativa" : ""]
                .filter(Boolean)
                .join(" ")}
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
    </div>
  );
}
