import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import "./badge.css";

export type BadgeTom = "neutral" | "success" | "warn" | "danger";
export type BadgeTamanho = "sm" | "md";
export type BadgeVariante = "neutra" | "tingida" | "lisa";

export type BadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** O estado em si. A cor só reforça: quem lê a tela precisa do texto. */
  children: ReactNode;
  /** Cor da bolinha. O fundo é sempre neutro — cor de fundo cheia não existe no design. */
  tom?: BadgeTom;
  /** 20px (`sm`) ou 24px (`md`). */
  tamanho?: BadgeTamanho;
  /**
   * `neutra` (padrão) tem fundo neutro e a cor só na bolinha. `tingida` pinta a
   * pílula inteira com o fundo claro do tom e o texto no tom escuro, como o
   * `.pill.acc` da referência. `lisa` não tem pílula: é o `.st` da referência,
   * bolinha de 6px e texto de 12px em `--text-3`, usado onde a tela lista pessoa
   * e presença (Gestão).
   */
  variante?: BadgeVariante;
  /** Bolinha de 6px à esquerda. Decorativa: o estado está no texto. */
  bolinha?: boolean;
  /** Contador no fim, para o caso "+3". */
  contagem?: number;
  /** Nome acessível, quando o texto visível é abreviado. */
  rotulo?: string;
};

/**
 * Pílula de estado do design aprovado.
 *
 * Uma só pílula para o produto inteiro: texto em 11,5/500 e, quando precisa, uma
 * bolinha de 6px na cor do tom. O fundo é neutro por padrão; `variante="tingida"`
 * pinta a pílula inteira, como a referência faz nos selos de destaque
 * (`.pill.acc`). **A cor nunca é o estado** — quem não distingue verde de vermelho
 * lê "Concluída" e "Atrasada" no texto, e é por isso que `children` é obrigatório e
 * a bolinha é `aria-hidden`.
 *
 * Não é interativo. Filtro que parece pílula e responde ao clique é `Button`
 * com `variante="fantasma"`, não Badge: componente que parece estático e aceita
 * clique é o que faz o teclado perder o fio.
 */
export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
  { children, tom = "neutral", tamanho = "md", variante = "neutra", bolinha = false, contagem, rotulo, className, ...rest },
  ref,
) {
  const classes = [
    "mb-badge",
    `mb-badge--${tom}`,
    `mb-badge--${tamanho}`,
    variante === "tingida" ? "mb-badge--tingida" : "",
    variante === "lisa" ? "mb-badge--lisa" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span ref={ref} className={classes} aria-label={rotulo} {...rest}>
      {bolinha ? <span className="mb-badge__bolinha" aria-hidden="true" /> : null}
      <span className="mb-badge__texto">{children}</span>
      {contagem !== undefined ? <span className="mb-badge__contagem">{`+${contagem}`}</span> : null}
    </span>
  );
});
