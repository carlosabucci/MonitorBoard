import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import "./field.css";

type BaseProps = {
  rotulo: string;
  /**
   * Esconde o rótulo na tela e mantém para leitor de tela. É o caso da busca em
   * barra de filtros: o desenho é um campo com ícone, mas quem não vê precisa
   * ouvir o que ele busca.
   */
  rotuloOculto?: boolean;
  /** Texto de apoio abaixo do campo. Some quando há erro, para não empilhar dois textos. */
  dica?: string;
  /** Mensagem de erro: pinta a borda, troca a dica e é anunciada por leitor de tela. */
  erro?: string;
  obrigatorio?: boolean;
  /** Ícone à esquerda, dentro do campo (busca, moeda, cadeado). */
  icone?: ReactNode;
  /** Conteúdo à direita, dentro do campo (unidade, atalho, botão de limpar). */
  sufixo?: ReactNode;
  /**
   * Altura da moldura: `padrao` são os 34px de formulário; `sm` são 26px, para
   * campo que divide a linha com as pílulas da barra de filtros.
   */
  tamanho?: "padrao" | "sm";

  /** Campo de várias linhas: mesma moldura, altura livre. */
  multilinha?: boolean;
};

export type FieldProps = BaseProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "id"> &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">;

/**
 * Campo de formulário: rótulo, moldura de 34px, dica e erro.
 *
 * O anel de foco é do wrapper (`:focus-within`), não do input, para o ícone e o
 * sufixo ficarem dentro do mesmo contorno — do contrário o foco acende só a
 * parte de texto e o campo parece quebrado.
 *
 * A dica e o erro são ligados ao input por `aria-describedby`, e o erro por
 * `aria-invalid`: quem usa leitor de tela ouve o motivo da recusa, não só que
 * o campo está vermelho.
 */
export const Field = forwardRef<HTMLInputElement & HTMLTextAreaElement, FieldProps>(function Field(
  { rotulo, rotuloOculto = false, dica, erro, obrigatorio = false, icone, sufixo, multilinha = false, tamanho = "padrao", className, disabled, ...rest },
  ref,
) {
  const id = useId();
  const idMensagem = `${id}-mensagem`;
  const temMensagem = Boolean(erro || dica);

  const props = {
    id,
    ref,
    disabled,
    className: "mb-field__input",
    "aria-invalid": erro ? true : undefined,
    "aria-describedby": temMensagem ? idMensagem : undefined,
    "aria-required": obrigatorio || undefined,
    ...rest,
  };

  return (
    <div
      className={[
        "mb-field",
        tamanho === "sm" ? "mb-field--sm" : "",
        erro ? "mb-field--erro" : "",
        disabled ? "mb-field--desabilitado" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <label className={["mb-field__label", rotuloOculto ? "mb-field__label--oculto" : ""].filter(Boolean).join(" ")} htmlFor={id}>
        {rotulo}
        {obrigatorio ? (
          <span className="mb-field__obrigatorio" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      <div className={["mb-field__control", multilinha ? "mb-field__control--multilinha" : ""].filter(Boolean).join(" ")}>
        {icone ? <span className="mb-field__icone">{icone}</span> : null}
        {multilinha ? <textarea {...props} /> : <input {...props} />}
        {sufixo ? <span className="mb-field__sufixo">{sufixo}</span> : null}
      </div>

      {temMensagem ? (
        <p id={idMensagem} className="mb-field__mensagem" role={erro ? "alert" : undefined}>
          {erro ?? dica}
        </p>
      ) : null}
    </div>
  );
});
