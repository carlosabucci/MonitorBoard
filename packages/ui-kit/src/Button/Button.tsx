import { type ButtonHTMLAttributes, forwardRef, type MouseEvent, type ReactNode } from "react";
import "./button.css";

type Variante = "primaria" | "secundaria" | "fantasma" | "perigo";
type Tamanho = "sm" | "md" | "lg";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  /** `sm` 28 (rodapé de modal) · `md` 32 (o do print) · `lg` 36 (ação grande). */
  tamanho?: Tamanho;
  carregando?: boolean;
  icone?: ReactNode;
  /** Lado do ícone. À direita quando ele indica o que vem depois (seta, abrir). */
  iconePosicao?: "esquerda" | "direita";
  /** Ocupa a largura disponível: formulário estreito, rodapé de cartão. */
  larguraTotal?: boolean;
};

/**
 * Botão do design aprovado: pílula de 32px, primária preta com gradiente sutil,
 * secundária branca com borda, fantasma sem borda, perigo preenchido.
 *
 * No toque ele comprime 3% e volta com mola — é o que dá a sensação de apertar
 * algo físico, sem custo de layout porque só `transform` anima.
 *
 * Carregando não muda a largura do botão: o rótulo continua ocupando o espaço
 * (invisível) e o giro é desenhado por cima, em posição absoluta. Trocar o
 * rótulo pelo giro encolheria o botão e a barra pularia a cada salvamento.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variante = "secundaria",
    tamanho = "md",
    carregando = false,
    icone,
    iconePosicao = "esquerda",
    larguraTotal = false,
    children,
    className,
    disabled,
    onClick,
    ...rest
  },
  ref,
) {
  const classes = [
    "mb-btn",
    `mb-btn--${variante}`,
    `mb-btn--${tamanho}`,
    carregando ? "mb-btn--loading" : "",
    larguraTotal ? "mb-btn--largura-total" : "",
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

  // Ícone é decoração ao lado do rótulo: sem `aria-hidden` o leitor de tela
  // pode anunciar o SVG antes do texto e o nome do botão fica pela metade.
  const elementoIcone = icone ? (
    <span className="mb-btn__icon" aria-hidden="true">
      {icone}
    </span>
  ) : null;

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
      {iconePosicao === "esquerda" ? elementoIcone : null}
      <span className="mb-btn__label">{children}</span>
      {iconePosicao === "direita" ? elementoIcone : null}
    </button>
  );
});
