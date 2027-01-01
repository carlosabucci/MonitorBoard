import { createPortal } from "react-dom";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import "./menu.css";

export type MenuItem =
  | {
      rotulo: string;
      icone?: ReactNode;
      onSelect: () => void;
      /** Item destrutivo: fecha e apaga, não pede confirmação aqui. */
      perigo?: boolean;
      desabilitado?: boolean;
      /** Marca o item como escolhido num grupo de escolha única (menuitemradio). */
      selecionado?: boolean;
      /** Atalho mostrado à direita do rótulo ("Ctrl+E"). Só informa: quem trata a tecla é a tela. */
      atalho?: string;
    }
  | { separador: true };

type Item = Extract<MenuItem, { rotulo: string }>;

function ehSeparador(item: MenuItem): item is { separador: true } {
  return "separador" in item;
}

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
  /** Abre já montado. Serve para print e teste; no produto o padrão é fechado. */
  abertoInicial?: boolean;
  /** Lado vertical. `auto` vira para cima quando não há espaço embaixo. */
  lado?: "auto" | "baixo" | "cima";
  /** Alinhamento horizontal. `auto` vira para a esquerda quando não cabe à direita. */
  alinhamento?: "auto" | "inicio" | "fim";
};

type Posicao = { vertical: "baixo" | "cima"; horizontal: "inicio" | "fim" };
type Coordenadas = { top: number; left: number };

const MARGEM = 8;
const LARGURA_MINIMA = 236;

/**
 * Menu de ações secundárias — o ⋯ do design aprovado.
 *
 * Abre com mola, fecha com fade curto, prende o foco enquanto está aberto,
 * fecha com Esc e com clique fora, e devolve o foco ao gatilho. Setas e Home/End
 * navegam; Tab sai do menu e fecha. Separador não é item: não recebe foco, não
 * entra na conta das setas e não é anunciado como opção.
 *
 * O lado e o alinhamento são medidos ao abrir: o menu vira para cima quando não
 * cabe embaixo e para a esquerda quando não cabe à direita, sempre com 8px de
 * folga da borda. Sem isso, o ⋯ da última linha abre metade fora da tela.
 */
export function Menu({
  gatilho,
  itens,
  rotulo,
  abertoInicial = false,
  lado = "auto",
  alinhamento = "auto",
}: MenuProps) {
  const [aberto, setAberto] = useState(abertoInicial);
  const id = useId();
  const gatilhoRef = useRef<HTMLButtonElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);
  const [indice, setIndice] = useState(0);
  const [posicao, setPosicao] = useState<Posicao>({ vertical: "baixo", horizontal: "fim" });
  /**
   * Onde o painel fica na janela. `null` até a primeira medição, que roda antes
   * do primeiro paint (`useLayoutEffect`), então ninguém vê o menu no canto.
   */
  const [coordenadas, setCoordenadas] = useState<Coordenadas | null>(null);

  const fechar = useCallback(() => {
    setAberto(false);
    gatilhoRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!aberto) return;

    const aoClicarFora = (e: MouseEvent) => {
      if (
        !painelRef.current?.contains(e.target as Node) &&
        !gatilhoRef.current?.contains(e.target as Node)
      ) {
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

  // Medição ao abrir e a cada mudança de tamanho da janela. O painel já está no
  // DOM neste ponto, então a largura e a altura são as de verdade, não uma
  // estimativa fixa que erra quando o rótulo é longo.
  useLayoutEffect(() => {
    if (!aberto) return;

    const medir = () => {
      const caixaGatilho = gatilhoRef.current?.getBoundingClientRect();
      if (!caixaGatilho) return;
      const caixaPainel = painelRef.current?.getBoundingClientRect();
      const largura = caixaPainel?.width || LARGURA_MINIMA;
      const altura = caixaPainel?.height || 0;
      const larguraJanela = window.innerWidth;
      const alturaJanela = window.innerHeight;

      let vertical: Posicao["vertical"] = "baixo";
      if (lado === "cima") {
        vertical = "cima";
      } else if (lado === "auto") {
        const cabeAbaixo = caixaGatilho.bottom + MARGEM + altura <= alturaJanela - MARGEM;
        const cabeAcima = caixaGatilho.top - MARGEM - altura >= MARGEM;
        vertical = !cabeAbaixo && cabeAcima ? "cima" : "baixo";
      }

      let horizontal: Posicao["horizontal"] = "fim";
      if (alinhamento === "inicio") {
        horizontal = "inicio";
      } else if (alinhamento === "auto") {
        const cabeAFim = caixaGatilho.right - largura >= MARGEM;
        const cabeAoInicio = caixaGatilho.left + largura <= larguraJanela - MARGEM;
        horizontal = cabeAFim ? "fim" : cabeAoInicio ? "inicio" : "fim";
      }

      const topo = vertical === "baixo" ? caixaGatilho.bottom + MARGEM : caixaGatilho.top - MARGEM - altura;
      const esquerdaBruta =
        horizontal === "fim" ? caixaGatilho.right - largura : caixaGatilho.left;
      const esquerda = Math.min(
        Math.max(MARGEM, esquerdaBruta),
        Math.max(MARGEM, larguraJanela - MARGEM - largura),
      );

      setPosicao({ vertical, horizontal });
      setCoordenadas({ top: Math.max(MARGEM, topo), left: esquerda });
    };

    medir();
    window.addEventListener("resize", medir);
    // O menu agora vive no `body`, então não anda junto com a rolagem do
    // conteúdo: quem rola é quem precisa remedir. Em captura, porque a rolagem
    // que importa aqui é a de dentro da tabela, não só a da janela.
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [aberto, lado, alinhamento]);

  const focaveis = itens.filter((item): item is Item => !ehSeparador(item) && !item.desabilitado);

  useEffect(() => {
    if (!aberto) return;
    const botoes = painelRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    botoes?.[indice]?.focus();
  }, [aberto, indice]);

  const aoTeclarPainel = (e: React.KeyboardEvent) => {
    const total = focaveis.length;
    if (total === 0) return;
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

  const classes = [
    "mb-menu",
    "mb-glass-2",
    "mb-anim-pop",
    posicao.horizontal === "fim" ? "mb-menu--direita" : "mb-menu--esquerda",
    posicao.vertical === "cima" ? "mb-menu--acima" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="mb-menu-wrap">
      {gatilho({
        onClick: () => setAberto((a) => !a),
        "aria-haspopup": "menu",
        "aria-expanded": aberto,
        "aria-controls": id,
        ref: gatilhoRef,
      })}
      {aberto && typeof document !== "undefined"
        ? createPortal(
        <div
          id={id}
          ref={painelRef}
          className={classes}
          style={{
            position: "fixed",
            top: coordenadas?.top ?? 0,
            left: coordenadas?.left ?? 0,
            right: "auto",
            bottom: "auto",
            visibility: coordenadas ? "visible" : "hidden",
          }}
          role="menu"
          aria-label={rotulo}
          onKeyDown={aoTeclarPainel}
        >
          {itens.map((item, posicaoItem) =>
            ehSeparador(item) ? (
              <div
                key={`separador-${posicaoItem}`}
                role="separator"
                className="mb-menu__separador"
              />
            ) : (
              <button
                key={item.rotulo}
                type="button"
                role={item.selecionado === undefined ? "menuitem" : "menuitemradio"}
                aria-checked={item.selecionado}
                className={["mb-menu__item", item.perigo ? "mb-menu__item--perigo" : ""]
                  .filter(Boolean)
                  .join(" ")}
                disabled={item.desabilitado}
                onClick={() => {
                  item.onSelect();
                  fechar();
                }}
              >
                {item.icone ? (
                  <span className="mb-menu__icon" aria-hidden="true">
                    {item.icone}
                  </span>
                ) : null}
                <span className="mb-menu__rotulo">{item.rotulo}</span>
                {item.atalho ? (
                  <span className="mb-menu__atalho" aria-hidden="true">
                    {item.atalho}
                  </span>
                ) : null}
              </button>
            ),
          )}
        </div>,
          document.body,
        )
        : null}
    </div>
  );
}
