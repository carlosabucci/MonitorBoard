import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import "./menu.css";

export type MenuItem = {
  rotulo: string;
  icone?: ReactNode;
  onSelect: () => void;
  /** Item destrutivo: fecha e apaga, não pede confirmação aqui. */
  perigo?: boolean;
  desabilitado?: boolean;
};

export type MenuProps = {
  /** Botão que abre o menu. Recebe as props de acessibilidade já ligadas. */
  gatilho: (props: {
    onClick: () => void;
    "aria-haspopup": "menu";
    "aria-expanded": boolean;
    "aria-controls": string;
    ref: React.Ref<HTMLButtonElement>;
  }) => ReactNode;
  itens: MenuItem[];
  rotulo: string;
};

/**
 * Menu de ações secundárias — o ⋯ do design aprovado.
 *
 * Abre com mola, fecha com fade curto, prende o foco enquanto está aberto,
 * fecha com Esc e com clique fora, e devolve o foco ao gatilho. Setas e Home/End
 * navegam; Tab sai do menu e fecha.
 */
export function Menu({ gatilho, itens, rotulo }: MenuProps) {
  const [aberto, setAberto] = useState(false);
  const id = useId();
  const gatilhoRef = useRef<HTMLButtonElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);

  const fechar = useCallback(() => {
    setAberto(false);
    gatilhoRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!aberto) return;

    const aoClicarFora = (e: MouseEvent) => {
      if (!painelRef.current?.contains(e.target as Node) && !gatilhoRef.current?.contains(e.target as Node)) {
        fechar();
      }
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        fechar();
      }
    };
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto, fechar]);

  useEffect(() => {
    if (!aberto) return;
    const botoes = painelRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    botoes?.[indice]?.focus();
  }, [aberto, indice]);

  const aoTeclarPainel = (e: React.KeyboardEvent) => {
    const total = itens.filter((i) => !i.desabilitado).length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndice((i) => (i + 1) % total);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndice((i) => (i - 1 + total) % total);
    } else if (e.key === "Home") {
      e.preventDefault();
      setIndice(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setIndice(total - 1);
    } else if (e.key === "Tab") {
      fechar();
    }
  };

  return (
    <div className="mb-menu-wrap">
      {gatilho({
        onClick: () => setAberto((a) => !a),
        "aria-haspopup": "menu",
        "aria-expanded": aberto,
        "aria-controls": id,
        ref: gatilhoRef,
      })}
      {aberto ? (
        <div
          id={id}
          ref={painelRef}
          className="mb-menu mb-glass-2 mb-anim-pop"
          role="menu"
          aria-label={rotulo}
          onKeyDown={aoTeclarPainel}
        >
          {itens.map((item) => (
            <button
              key={item.rotulo}
              role="menuitem"
              className={["mb-menu__item", item.perigo ? "mb-menu__item--perigo" : ""].filter(Boolean).join(" ")}
              disabled={item.desabilitado}
              onClick={() => {
                item.onSelect();
                fechar();
              }}
            >
              {item.icone ? <span className="mb-menu__icon">{item.icone}</span> : null}
              {item.rotulo}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
