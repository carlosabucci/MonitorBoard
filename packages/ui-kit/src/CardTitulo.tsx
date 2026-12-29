import type { CSSProperties, ReactNode } from "react";

export type CardTituloProps = {
  children: ReactNode;
  /** Corpo do título em px. O padrão é o do painel; o card grande usa 16.6. */
  tamanho?: number;
  /** Ação no canto direito (link "Ver todos", "esta semana"). */
  acao?: ReactNode;
  style?: CSSProperties;
};

/**
 * Título de cartão: Inter 600, tracking levemente negativo, na cor de texto do
 * painel. Existe porque o mesmo par título+ação se repete em todos os cartões e
 * o alinhamento entre eles é o que faz a grade parecer reta.
 */
export function CardTitulo({ children, tamanho = 14, acao, style }: CardTituloProps) {
  const texto = { fontSize: tamanho, fontWeight: 600, color: "var(--p-texto, #1d1d1f)", letterSpacing: "-0.005em", lineHeight: 1.45 } as const;
  if (!acao) return <div style={{ ...texto, ...style }}>{children}</div>;
  const titulo = <span style={texto}>{children}</span>;
  return (
    <div style={{ display: "flex", justifyContent: "space-between", ...style }}>
      {titulo}
      {acao}
    </div>
  );
}
