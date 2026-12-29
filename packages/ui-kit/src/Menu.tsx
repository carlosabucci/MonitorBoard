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
  /**
   * Lado em que o painel abre. "cima" é para gatilho colado no rodapé da
   * janela, como o avatar do canto: abrindo para baixo o menu sai da tela.
   */
  lado?: "baixo" | "cima";
  /** Abre já montado. Serve para print e teste; no produto o padrão é fechado. */
  abertoInicial?: boolean;
};

/**
 * Menu de ações secundárias — o ⋯ do design aprovado.
 *
 * Abre com mola, fecha com fade curto, prende o foco enquanto está aberto,
 * fecha com Esc e com clique fora, e devolve o foco ao gatilho. Setas e Home/End
 * navegam; Tab sai do menu e fecha.
 */
export function Menu({ gatilho, itens, rotulo, lado = "baixo", abertoInicial = false }: MenuProps) {
  const [aberto, setAberto] = useState(abertoInicial);
  const id = useId();
  const gatilhoRef = useRef<HTMLButtonElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);
  // Alinhamento medido ao abrir: o menu abre para a esquerda quando o gatilho
  // está perto da borda direita e para a direita quando não há espaço à
  // esquerda. Sem isso, o menu sai cortado em metade das posições.
  const [alinhamento, setAlinhamento] = useState<"direita" | "esquerda">("direita");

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
    if (!aberto || !gatilhoRef.current) return;
    const caixa = gatilhoRef.current.getBoundingClientRect();
    const largura = 236;
    const cabeAEsquerda = caixa.right - largura >= 8;
    setAlinhamento(cabeAEsquerda ? "direita" : "esquerda");
  }, [aberto]);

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
          className={`mb-menu mb-glass-2 mb-anim-pop mb-menu--${alinhamento} mb-menu--${lado}`}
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
