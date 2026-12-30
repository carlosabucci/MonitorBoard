import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from "react";
import "./icon-button.css";

type Tom = "neutro" | "fantasma" | "perigo";
type Tamanho = "sm" | "md" | "lg";
type Formato = "redondo" | "quadrado";
type TamanhoIcone = 16 | 18 | 22;

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Obrigatório: é o único texto que o leitor de tela recebe. */
  rotulo: string;
  icone: ReactNode;
  /** `perigo` pinta o hover de vermelho, para fechar e excluir. */
  tom?: Tom;
  /** `sm` 28 · `md` 32 (o do ⋯ aprovado) · `lg` 40. */
  tamanho?: Tamanho;
  /** `redondo` é o círculo do ⋯; `quadrado` tem raio 8, como o botão de menu. */
  formato?: Formato;
  /** Lado do ícone dentro do alvo. O padrão acompanha o tamanho do botão. */
  tamanhoIcone?: TamanhoIcone;
  carregando?: boolean;
};

/**
 * Botão de ícone: círculo de 32px, o mesmo do ⋯ aprovado.
 *
 * Sem rótulo visível, então `rotulo` é obrigatório por tipo — não dá para
 * esquecer e entregar um botão mudo para quem usa leitor de tela.
 *
 * O alvo de toque de 28px continua clicável em 32×32: a área é estendida por um
 * `::before` de 2px em volta, sem mudar o desenho nem o layout (WCAG 2.2 AA).
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    rotulo,
    icone,
    tom = "neutro",
    tamanho = "md",
    formato = "redondo",
    tamanhoIcone,
    carregando = false,
    className,
    type = "button",
    onClick,
    disabled,
    ...rest
  },
  ref,
) {
  const classes = [
    "mb-iconbtn",
    `mb-iconbtn--${tom}`,
    `mb-iconbtn--${tamanho}`,
    `mb-iconbtn--${formato}`,
    tamanhoIcone ? `mb-iconbtn--ico-${tamanhoIcone}` : "",
    carregando ? "mb-iconbtn--loading" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      aria-label={rotulo}
      title={rotulo}
      aria-busy={carregando || undefined}
      aria-disabled={carregando || undefined}
      disabled={disabled}
      onClick={carregando ? (evento) => evento.preventDefault() : onClick}
      {...rest}
    >
      {/* O ícone é decoração: o nome acessível já vem do `aria-label`. Sem o
          `aria-hidden` o leitor de tela pode anunciar o SVG duas vezes. */}
      <span className="mb-iconbtn__icon" aria-hidden="true">
        {icone}
      </span>
    </button>
  );
});
