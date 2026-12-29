import type { ReactNode } from "react";

/**
 * Peças de página que se repetem em toda tela: cabeçalho, barra de filtros e a
 * pílula de filtro. Ficam no kit para a tela só compor — nada de cada tela
 * reinventar o cabeçalho com medidas próprias.
 */

export type CabecalhoPaginaProps = {
  titulo: string;
  /** Linha de apoio: resumo, período, "dados de demonstração". */
  subtitulo?: ReactNode;
  /** Ações à direita (botão primário, ⋯). */
  acoes?: ReactNode;
};

export function CabecalhoPagina({ titulo, subtitulo, acoes }: CabecalhoPaginaProps) {
  return (
    // Título e resumo na mesma linha, na linha de base: é o desenho da referência
    // ("Contratação  6 em processo · 3 vagas abertas"). Antes o resumo caía numa
    // segunda linha e empurrava a barra de filtros e os cartões para baixo.
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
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
};

/** Pílula de filtro: fundo `--p-inset`, 34px de altura, seta opcional. */
export function PilulaFiltro({ children, seta = true }: PilulaFiltroProps) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 7,
        height: 34,
        padding: "0 12px",
        borderRadius: 9,
        fontSize: 13,
        color: "var(--p-texto, var(--mb-text))",
        background: "var(--p-inset, var(--mb-surface-2))",
      }}
    >
      {children}
      {seta ? (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path d="M2.2 4l2.8 2.8L7.8 4" stroke="var(--p-seta, var(--mb-text-3))" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </span>
  );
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
