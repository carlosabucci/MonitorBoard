import type { CSSProperties, HTMLAttributes } from "react";
import "./shimmer.css";

export type ShimmerRaio = "none" | "sm" | "md" | "lg" | "full";

export type ShimmerProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** Largura do bloco. Padrão 100%. */
  width?: number | string;
  /** Altura do bloco. Padrão 16. */
  height?: number | string;
  /** Raio: bloco pequeno, texto, cartão, ou círculo (avatar). */
  rounded?: ShimmerRaio;
  /** Desliga a passagem do brilho — para print e teste de regressão visual. */
  animate?: boolean;
  /** Texto que o leitor de tela recebe. Padrão "Carregando…". */
  rotulo?: string;
  /**
   * Bloco decorativo, dentro de uma área de status que já anuncia o
   * carregamento. Sem `role`, sem `aria-busy`, sem rótulo: treze blocos de um
   * esqueleto não podem ser treze regiões de status (#791).
   */
  decorativo?: boolean;
};

const RAIO: Record<ShimmerRaio, string> = {
  none: "0",
  sm: "4px",
  md: "6px",
  lg: "12px",
  full: "999px",
};

const paraCss = (v: number | string | undefined): string | undefined =>
  v === undefined ? undefined : typeof v === "number" ? `${v}px` : v;

/**
 * Bloco de carregamento com brilho deslizante.
 *
 * O `Skeleton` desenha linhas de texto; este desenha a forma do conteúdo —
 * cartão, imagem, avatar, gráfico — com a mesma passagem de brilho. A ideia veio
 * do Shimmer Skeleton do unlumen UI (que não declara licença na página, então
 * este é escrito aqui, com os tokens do design aprovado, e não copiado).
 *
 * Acessibilidade: sozinho, o bloco é `role="status"` com `aria-busy`, anuncia
 * "Carregando…" uma vez e não expõe nada além disso. Dentro de uma tela que já
 * tem a sua área de status, use `decorativo`: o bloco vira `aria-hidden` e a
 * tela continua anunciando o carregamento uma vez só. O brilho é sempre
 * `aria-hidden` e vira opacidade estática em `prefers-reduced-motion`.
 */
export function Shimmer({
  width,
  height = 16,
  rounded = "md",
  animate = true,
  rotulo = "Carregando…",
  decorativo = false,
  className,
  style,
  ...rest
}: ShimmerProps) {
  const medidas: CSSProperties = {
    width: paraCss(width) ?? "100%",
    height: paraCss(height),
    borderRadius: RAIO[rounded],
    ...style,
  };

  const classe = ["mb-shimmer", animate ? "" : "mb-shimmer--parado", className ?? ""].filter(Boolean).join(" ");

  if (decorativo) {
    return (
      <span className={classe} aria-hidden="true" style={medidas} {...rest}>
        <span className="mb-shimmer__brilho" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span className={classe} role="status" aria-busy="true" style={medidas} {...rest}>
      <span className="mb-oculto">{rotulo}</span>
      <span className="mb-shimmer__brilho" aria-hidden="true" />
    </span>
  );
}
