import {
  forwardRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
  useId,
} from "react";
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
   * Altura da moldura: `padrao` são os 32px de formulário do print, `alto` são
   * 40px para o campo que divide a linha com um botão grande, e `sm` são 26px,
   * para campo que divide a linha com as pílulas da barra de filtros.
   */
  tamanho?: "sm" | "padrao" | "alto";

  /** Campo de várias linhas: mesma moldura, altura livre (103px de partida). */
  multilinha?: boolean;
};

/**
 * Props em união e não em interseção: `multilinha` decide se o campo é `input`
 * ou `textarea`, e é isso que dá tipo ao `onChange` de quem usa. Com a
 * interseção dos dois, o `e` do `onChange` virava a interseção dos dois eventos
 * e o TypeScript não conseguia inferir nada.
 */
export type FieldProps = BaseProps &
  (
    | ({ multilinha?: false } & Omit<InputHTMLAttributes<HTMLInputElement>, "id">)
    | ({ multilinha: true } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">)
  );

/** Tipo interno do que sobra para o campo, depois de separar as props da moldura. */
type PropsDoCampo = InputHTMLAttributes<HTMLInputElement> & TextareaHTMLAttributes<HTMLTextAreaElement>;

/**
 * Campo de formulário: rótulo, moldura de 32px, dica e erro.
 *
 * O anel de foco é do wrapper (`:focus-within`), não do input, para o ícone e o
 * sufixo ficarem dentro do mesmo contorno — do contrário o foco acende só a
 * parte de texto e o campo parece quebrado. O halo é em camadas (1px, 5px,
 * 13px e a projeção de 16px), como no print do modal.
 *
 * A dica e o erro são ligados ao input por `aria-describedby`, e o erro por
 * `aria-invalid`: quem usa leitor de tela ouve o motivo da recusa, não só que
 * o campo está vermelho. A mensagem ocupa sempre o mesmo lugar — erro substitui
 * dica em vez de somar linha, então o formulário não pula quando a validação
 * aparece.
 */
export const Field = forwardRef<HTMLInputElement & HTMLTextAreaElement, FieldProps>(function Field(
  propsDaTela,
  ref,
) {
  const {
    rotulo,
    rotuloOculto = false,
    dica,
    erro,
    obrigatorio = false,
    icone,
    sufixo,
    multilinha = false,
    tamanho = "padrao",
    className,
    disabled,
    readOnly,
    ...rest
  } = propsDaTela as BaseProps & PropsDoCampo;
  const id = useId();
  const idMensagem = `${id}-mensagem`;
  const temMensagem = Boolean(erro || dica);

  const props = {
    id,
    ref,
    disabled,
    readOnly,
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
        `mb-field--${tamanho}`,
        erro ? "mb-field--erro" : "",
        disabled ? "mb-field--desabilitado" : "",
        readOnly ? "mb-field--somente-leitura" : "",
        className ?? "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <label
        className={["mb-field__label", rotuloOculto ? "mb-oculto" : ""].filter(Boolean).join(" ")}
        htmlFor={id}
      >
        {rotulo}
        {obrigatorio ? (
          <span className="mb-field__obrigatorio" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      <div
        className={["mb-field__control", multilinha ? "mb-field__control--multilinha" : ""]
          .filter(Boolean)
          .join(" ")}
      >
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
