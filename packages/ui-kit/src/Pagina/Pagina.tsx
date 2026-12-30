import { CabecalhoFaixa } from "../CabecalhoFaixa";
import type { ButtonHTMLAttributes, CSSProperties } from "react";
import { forwardRef, useEffect, useRef, useState } from "react";
import "./pagina.css";
import type { ReactNode } from "react";

/**
 * Peças de página que se repetem em toda tela: o cabeçalho e a pílula de
 * filtro. Ficam no kit para a tela só compor — nada de cada tela reinventar o
 * cabeçalho com medidas próprias.
 */

/**
 * Cabeçalho grudado com blur ao rolar (#55).
 *
 * O cabeçalho fica no topo do que rola; quando a rolagem passa de 8px ele vira
 * vidro (fundo translúcido, blur de 8px e um filete embaixo) e volta a sólido
 * abaixo de 4px. Os dois limites diferentes são de propósito: com um só, o
 * cabeçalho pisca quando a rolagem para em cima do limite.
 *
 * O elemento que rola é o ancestral mais próximo com `overflow-y` de rolagem —
 * no app é o contêiner da tela. Sem ancestral rolável (catálogo, teste), o
 * cabeçalho fica sólido e nada é escutado.
 */
function useCabecalhoGrudado() {
  const referencia = useRef<HTMLDivElement | null>(null);
  const [grudado, setGrudado] = useState(false);

  useEffect(() => {
    const elemento = referencia.current;
    if (!elemento) return;

    /**
     * O contêiner que rola é o primeiro ancestral com `overflow-y` de rolagem.
     * Ele é procurado a cada rolagem, e não uma vez na montagem: todas as telas
     * ficam montadas ao mesmo tempo, e a que está escondida ainda não tem
     * contêiner rolável. Procurar de novo custa uma caminhada curta na árvore.
     */
    const encontrarRolavel = (): HTMLElement | null => {
      let atual = elemento.parentElement;
      while (atual) {
        if (/(auto|scroll)/.test(window.getComputedStyle(atual).overflowY)) return atual;
        atual = atual.parentElement;
      }
      return null;
    };

    const aoRolar = () => {
      // Cabeçalho de tela escondida não tem retângulo: nada a fazer.
      if (elemento.getClientRects().length === 0) return;
      const topo = encontrarRolavel()?.scrollTop ?? 0;
      // Entra em 8px e só sai abaixo de 4px: com um limite só, o cabeçalho
      // pisca quando a rolagem para em cima dele.
      setGrudado((anterior) => (anterior ? topo > 4 : topo >= 8));
    };

    // `scroll` não borbulha, mas a fase de captura no documento pega a rolagem
    // de qualquer contêiner — inclusive a da tela que ainda vai ser montada.
    document.addEventListener("scroll", aoRolar, { capture: true, passive: true });
    aoRolar();
    return () => document.removeEventListener("scroll", aoRolar, true);
  }, []);

  return { referencia, grudado };
}

export type CabecalhoPaginaProps = {
  titulo: string;
  /** Linha de apoio: resumo, período, "dados de demonstração". */
  subtitulo?: ReactNode;
  /** Ações à direita do título: ⋯, secundária e primária, nesta ordem. */
  acoes?: ReactNode;
  /** Fileira de filtros, na segunda linha da faixa. */
  filtros?: ReactNode;
};

export function CabecalhoPagina({ titulo, subtitulo, acoes, filtros }: CabecalhoPaginaProps) {
  const { referencia, grudado } = useCabecalhoGrudado();

  // Todas as telas abrem com a mesma faixa do mockup. O cabeçalho antigo (título
  // de 24px solto sobre o conteúdo) não existe mais: quem chama `CabecalhoPagina`
  // recebe a faixa com o ícone, o título de 16px e o resumo de 14px. A classe do
  // cabeçalho fica no contêiner para a rolagem continuar podendo marcá-lo.
  // O invólucro é `<div>` de propósito: o `<header>` é a faixa em si
  // (`CabecalhoFaixa`), e um `header` dentro de outro não vale como landmark.
  return (
    <div ref={referencia} className={`mb-cabecalho${grudado ? " mb-cabecalho--grudado" : ""}`}>
      <CabecalhoFaixa titulo={titulo} meta={subtitulo} acoes={acoes} filtros={filtros} />
    </div>
  );
}

export type PilulaFiltroProps = {
  children: ReactNode;
  /** Ícone à esquerda, como nas pílulas de filtro do mockup. */
  icone?: ReactNode;
  /** Mostra a seta de "abre opções". */
  seta?: boolean;
  /** Com ação, a pílula vira um botão (gatilho de menu, por exemplo). */
  onClick?: () => void;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "children" | "type">;

/** Pílula de filtro: fundo `--p-inset`, 34px de altura, seta opcional. */
export const PilulaFiltro = forwardRef<HTMLButtonElement, PilulaFiltroProps>(function PilulaFiltro(
  { children, icone, seta = true, onClick, ...resto },
  ref,
) {
  const estilo: CSSProperties = {
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        height: 32,
        padding: "0 14px",
        borderRadius: 999,
        fontSize: 14,
        color: "var(--p-texto, var(--mb-text))",
        background: "var(--p-chip-barra, #ebebeb)",
        ...(onClick ? { border: 0, cursor: "pointer", fontFamily: "inherit" } : null),
      };
  const conteudo = (
    <>
      {icone ? <span style={{ display: "inline-flex", color: "var(--p-suave, var(--mb-text-2))" }}>{icone}</span> : null}
      {children}
      {seta ? (
        <svg width="14" height="14" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path d="M2.2 4l2.8 2.8L7.8 4" stroke="var(--p-seta, var(--mb-text-3))" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </>
  );
  if (onClick || Object.keys(resto).length > 0) {
    return (
      <button ref={ref} type="button" onClick={onClick} style={estilo} {...resto}>
        {conteudo}
      </button>
    );
  }
  return <span style={estilo}>{conteudo}</span>;
});

/**
 * O invólucro do conteúdo de uma tela, com o respiro do mockup.
 *
 * `.content` da referência tem `14px 20px 26px`, e a página de detalhe usa
 * `.content.det` com `padding-top: 22px` — a faixa de cabeçalho já traz o
 * respiro de cima nas telas de lista, e a de detalhe não tem faixa, então o
 * respiro tem que vir daqui. Sem isto o botão de voltar encosta na borda.
 */
export function ConteudoDaPagina({
  detalhe = false,
  gap = 16,
  children,
  style,
}: {
  /** Página de detalhe: o topo ganha os 22px do `.content.det`. */
  detalhe?: boolean;
  gap?: number;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap,
        padding: `${detalhe ? 22 : 0}px 22px 12px 21px`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
