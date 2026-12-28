import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import "./button.css";

type Variante = "primaria" | "secundaria" | "fantasma";
type Tamanho = "md" | "sm";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  tamanho?: Tamanho;
  carregando?: boolean;
  icone?: ReactNode;
};

/**
 * Botão do design aprovado: pílula de 32px, primária preta com gradiente sutil,
 * secundária branca com borda, fantasma sem borda.
 *
 * No toque ele comprime 3% e volta com mola — é o que dá a sensação de apertar
 * algo físico, sem custo de layout porque só `transform` anima.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variante = "secundaria", tamanho = "md", carregando = false, icone, children, className, disabled, ...rest },
  ref,
) {
  const classes = [
    "mb-btn",
    `mb-btn--${variante}`,
    `mb-btn--${tamanho}`,
    carregando ? "mb-btn--loading" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      ref={ref}
      className={classes}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      {...rest}
    >
      {icone ? <span className="mb-btn__icon">{icone}</span> : null}
      <span className="mb-btn__label">{children}</span>
    </button>
  );
});
