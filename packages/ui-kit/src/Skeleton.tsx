import type { CSSProperties, HTMLAttributes } from "react";
import "./skeleton.css";

export type SkeletonProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** Largura de cada barra. Padrão 100%. */
  width?: number | string;
  /** Altura de cada barra. Padrão 12. */
  height?: number | string;
  /** Raio. 6 para bloco e texto, 999 para avatar. */
  raio?: number;
  /** Parágrafo de N linhas; a última sai a 60% da largura. */
  linhas?: number;
  /** Texto que o leitor de tela recebe. Padrão "Carregando…". */
  rotulo?: string;
};

const paraCss = (v: number | string | undefined): string | undefined =>
  v === undefined ? undefined : typeof v === "number" ? `${v}px` : v;

/**
 * Esqueleto de carregamento do design aprovado.
 *
 * Composição por forma, não variantes prontas: cada tela desenha o esqueleto com
 * as medidas reais do conteúdo (`<Skeleton height={24} width={120} />`), então o
 * salto do carregamento para o conteúdo é mínimo.
 *
 * Acessibilidade: as barras são `aria-hidden` (não há nada para ler nelas) e o
 * componente é um `role="status"` com `aria-busy`, anunciando "Carregando…" uma
 * vez. Sem isso, leitor de tela lê uma tela vazia e depois o conteúdo aparece
 * sem explicação.
 *
 * O brilho é animação de `transform`, desligada em `prefers-reduced-motion` pelo
 * CSS — quem pediu menos movimento vê opacidade estática, não um bloco piscando.
 */
export function Skeleton({ width, height = 12, raio = 6, linhas = 1, rotulo = "Carregando…", className, ...rest }: SkeletonProps) {
  const total = Math.max(1, linhas);
  const barras = Array.from({ length: total }, (_, i) => {
    const ultima = i === total - 1 && total > 1;
    const estilo: CSSProperties = {
      width: ultima ? "60%" : paraCss(width) ?? "100%",
      height: paraCss(height),
      borderRadius: `${raio}px`,
    };
    return <span key={i} className="mb-skeleton__barra" style={estilo} aria-hidden="true" />;
  });

  return (
    <span
      className={["mb-skeleton", total > 1 ? "mb-skeleton--paragrafo" : "", className ?? ""].filter(Boolean).join(" ")}
      role="status"
      aria-busy="true"
      {...rest}
    >
      <span className="mb-skeleton__sr">{rotulo}</span>
      {barras}
    </span>
  );
}
