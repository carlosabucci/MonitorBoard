import type { ReactNode } from "react";

export type TabelaGradeProps = {
  /** Rótulos do cabeçalho, na ordem das colunas. */
  colunas: string[];
  /** `grid-template-columns` das duas grades (cabeçalho e linhas). */
  larguras: string;
  /** Espaço entre colunas em px. */
  gap?: number;
  /** Cada linha traz as células, na ordem das colunas (normalmente um fragmento). */
  linhas: ReactNode[];
  /** Cabeçalho sangrando para fora do padding do cartão. */
  sangria?: number;
  /** Cor do texto por linha (linha concluída fica mais fraca). */
  corLinha?: (indice: number) => string | undefined;
  style?: React.CSSProperties;
};

/**
 * Tabela em grade: cabeçalho em faixa cheia, linhas separadas por 1px e a
 * primeira sem separador (o do cabeçalho já fecha a faixa). Usa grid e não
 * `<table>` de propósito: as colunas do painel têm larguras proporcionais e o
 * cabeçalho precisa sangrar até a borda do cartão.
 */
export function TabelaGrade({ colunas, larguras, gap = 8, linhas, sangria = 18, corLinha, style }: TabelaGradeProps) {
  const grade = { display: "grid", gridTemplateColumns: larguras, gap } as const;
  return (
    <div style={style}>
      <div style={{
        ...grade,
        fontSize: 13, color: "var(--p-cabecalho-texto, #4a4a52)", fontWeight: 450,
        padding: "9px 11px 9px", margin: `0 -${sangria}px 0`,
        borderBottom: "1px solid var(--p-linha, #ececef)", borderRadius: 0,
        background: "var(--p-inset, #f7f7f7)",
      }}>
        {colunas.map((c, i) => <span key={i}>{c}</span>)}
      </div>
      {linhas.map((celulas, i) => (
        <div key={i} style={{
          ...grade, alignItems: "center", fontSize: 13.4, margin: `0 -${sangria}px`,
          padding: "10px 11px",
          borderTop: i === 0 ? "none" : "1px solid var(--p-linha, #ececef)",
          color: corLinha?.(i),
        }}>
          {celulas}
        </div>
      ))}
    </div>
  );
}
