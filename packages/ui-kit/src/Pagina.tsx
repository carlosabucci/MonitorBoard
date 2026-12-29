import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import "./pagina.css";
import type { ReactNode } from "react";

/**
 * Peças de página que se repetem em toda tela: cabeçalho, barra de filtros e a
 * pílula de filtro. Ficam no kit para a tela só compor — nada de cada tela
 * reinventar o cabeçalho com medidas próprias.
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
  /** Ações à direita (botão primário, ⋯). */
  acoes?: ReactNode;
};

export function CabecalhoPagina({ titulo, subtitulo, acoes }: CabecalhoPaginaProps) {
  const { referencia, grudado } = useCabecalhoGrudado();

  return (
    // Título e resumo na mesma linha, na linha de base: é o desenho da referência
    // ("Contratação  6 em processo · 3 vagas abertas"). Antes o resumo caía numa
    // segunda linha e empurrava a barra de filtros e os cartões para baixo.
    <div
      ref={referencia}
      className={`mb-cabecalho${grudado ? " mb-cabecalho--grudado" : ""}`}
      /*
       * 41px de altura mínima: é a altura do cabeçalho na referência. Tela cujas
       * ações são botões pequenos ficava com 32px e puxava a barra de filtros
       * 8px para cima (Tarefas e Relatórios contra o mockup).
       */
      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, minHeight: 41 }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, minWidth: 0, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0, color: "var(--p-texto, var(--mb-text))" }}>
          {titulo}
        </h1>
        {subtitulo ? (
          <div style={{ fontSize: 13, color: "var(--p-suave, var(--mb-text-2))" }}>{subtitulo}</div>
        ) : null}
      </div>
      {acoes ? <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "0 0 auto" }}>{acoes}</div> : null}
    </div>
  );
}

export type PilulaFiltroProps = {
  children: ReactNode;
  /** Mostra a seta de "abre opções". */
  seta?: boolean;
  /** Com ação, a pílula vira um botão (gatilho de menu, por exemplo). */
  onClick?: () => void;
};

/** Pílula de filtro: fundo `--p-inset`, 34px de altura, seta opcional. */
export function PilulaFiltro({ children, seta = true, onClick }: PilulaFiltroProps) {
  const estilo: CSSProperties = {
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        height: 26,
        padding: "0 10px",
        borderRadius: 8,
        fontSize: 12.5,
        color: "var(--p-texto, var(--mb-text))",
        background: "var(--p-inset, var(--mb-surface-2))",
        ...(onClick ? { border: 0, cursor: "pointer", fontFamily: "inherit" } : null),
      };
  const conteudo = (
    <>
      {children}
      {seta ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path d="M2.2 4l2.8 2.8L7.8 4" stroke="var(--p-seta, var(--mb-text-3))" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </>
  );
  if (onClick) {
    return <button type="button" onClick={onClick} style={estilo}>{conteudo}</button>;
  }
  return <span style={estilo}>{conteudo}</span>;
}

export type BarraFiltrosProps = {
  /** Filtros à esquerda, normalmente `PilulaFiltro`. */
  filtros: ReactNode;
  /** Ações à direita (Exportar, Nova vaga). */
  acoes?: ReactNode;
};

export function BarraFiltros({ filtros, acoes }: BarraFiltrosProps) {
  return (
    // Sem margem negativa: o fundo da primeira pílula começa na mesma borda do
    // título da página e dos cartões. Com o deslocamento, o fundo vazava para a
    // esquerda e era cortado pela borda da área de conteúdo.
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>{filtros}</div>
      {acoes ? <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>{acoes}</div> : null}
    </div>
  );
}
