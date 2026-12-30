import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";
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
  { variante = "secundaria", tamanho = "md", carregando = false, icone, children, className, disabled, onClick, ...rest },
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

  // Ocupado não é o mesmo que desabilitado: em carregamento o botão continua no
  // foco (o usuário de teclado não perde o lugar) e o clique é bloqueado aqui.
  // `disabled` de verdade tira do foco, e aí a issue #93 manda usar assim só
  // quando o botão não pode ser acionado de jeito nenhum.
  const aoClicar = carregando
    ? (evento: MouseEvent<HTMLButtonElement>) => {
        evento.preventDefault();
      }
    : onClick;

  return (
    <button
      ref={ref}
      className={classes}
      disabled={disabled}
      aria-busy={carregando || undefined}
      aria-disabled={carregando || undefined}
      onClick={aoClicar}
      {...rest}
    >
      {icone ? <span className="mb-btn__icon">{icone}</span> : null}
      <span className="mb-btn__label">{children}</span>
    </button>
  );
});
