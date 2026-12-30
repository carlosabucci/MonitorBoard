import type { HTMLAttributes, ReactNode } from "react";
import { Button } from "../Button";
import "./empty-state.css";

export type EmptyStateProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & {
  /** Ilustração própria do produto (SVG nosso), nunca imagem de terceiro. */
  ilustracao?: ReactNode;
  /** Título do vazio. Chega pronto da tela: o i18n é de quem usa. */
  titulo: string;
  /** Uma linha explicando o que fazer, quando o título não basta. */
  descricao?: string;
  /** Ação principal. Sem ela, o vazio só informa. */
  acao?: { rotulo: string; aoClicar: () => void };
  /** `md` ocupa a tela; `sm` vive dentro de um cartão e não mostra ilustração. */
  tamanho?: "sm" | "md";
};

/**
 * Estado vazio do design aprovado.
 *
 * A regra do produto: tela sem dado não é tela em branco, é tela que explica o
 * que aparece ali e o que fazer para encher. Por isso `titulo` é obrigatório e a
 * ação é opcional mas recomendada quando existe um próximo passo óbvio.
 *
 * O componente não tem texto próprio: título, descrição e rótulo da ação chegam
 * prontos da tela, já traduzidos. Assim o mesmo vazio serve aos três idiomas sem
 * o kit saber que i18n existe.
 */
export function EmptyState({
  ilustracao,
  titulo,
  descricao,
  acao,
  tamanho = "md",
  className,
  ...rest
}: EmptyStateProps) {
  const comIlustracao = tamanho === "md" && Boolean(ilustracao);

  return (
    <div
      className={["mb-vazio", `mb-vazio--${tamanho}`, className ?? ""].filter(Boolean).join(" ")}
      {...rest}
    >
      {comIlustracao ? (
        <div className="mb-vazio__ilustracao" aria-hidden="true">
          {ilustracao}
        </div>
      ) : null}
      <p className="mb-vazio__titulo">{titulo}</p>
      {descricao ? <p className="mb-vazio__descricao">{descricao}</p> : null}
      {acao ? (
        <div className="mb-vazio__acao">
          <Button variante="secundaria" onClick={acao.aoClicar}>
            {acao.rotulo}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
