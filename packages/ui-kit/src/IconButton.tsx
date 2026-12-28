import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import "./icon-button.css";

export type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Obrigatório: é o único texto que o leitor de tela recebe. */
  rotulo: string;
  icone: ReactNode;
  /** `perigo` pinta o hover de vermelho, para fechar e excluir. */
  tom?: "neutro" | "perigo";
};

/**
 * Botão de ícone: círculo de 32px, o mesmo do ⋯ aprovado.
 *
 * Sem rótulo visível, então `rotulo` é obrigatório por tipo — não dá para
 * esquecer e entregar um botão mudo para quem usa leitor de tela.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { rotulo, icone, tom = "neutro", className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={["mb-iconbtn", `mb-iconbtn--${tom}`, className ?? ""].filter(Boolean).join(" ")}
      aria-label={rotulo}
      title={rotulo}
      {...rest}
    >
      {icone}
    </button>
  );
});
