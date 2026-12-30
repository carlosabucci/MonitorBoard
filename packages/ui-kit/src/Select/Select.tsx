import { forwardRef, type SelectHTMLAttributes, useId } from "react";
import "./select.css";

/** Uma opção do `Select`: o valor é o que a API grava, o rótulo é o que a tela mostra. */
export type SelectOpcao = { valor: string; rotulo: string };

export type SelectProps = {
  rotulo: string;
  /** Esconde o rótulo na tela e mantém para leitor de tela, como no `Field`. */
  rotuloOculto?: boolean;
  /** Texto de apoio abaixo do campo. Some quando há erro. */
  dica?: string;
  /** Mensagem de erro: pinta a borda, troca a dica e é anunciada por leitor de tela. */
  erro?: string;
  obrigatorio?: boolean;
  /** Altura da moldura: a mesma escala do `Field`. */
  tamanho?: "sm" | "padrao" | "alto";
  opcoes: SelectOpcao[];
  /**
   * Texto da primeira opção vazia ("Escolha o país"). Sem ela, o primeiro item
   * da lista aparece selecionado sem ninguém ter escolhido — que é como um
   * campo obrigatório passa despercebido.
   */
  vazio?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "size">;

/**
 * Escolha entre poucas opções, na mesma moldura do `Field` (#952).
 *
 * O kit não tinha `Select` e as telas usavam `<select>` nativo com as classes do
 * `Field` à mão — cada uma repetia rótulo, erro e a caixa de 32px. Aqui a
 * moldura, o rótulo e a mensagem são os mesmos do campo de texto, e a seta é
 * desenhada por nós: a nativa muda de forma e de tamanho em cada navegador e
 * ficava fora da medida do print.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    rotulo,
    rotuloOculto = false,
    dica,
    erro,
    obrigatorio = false,
    tamanho = "padrao",
    opcoes,
    vazio,
    className,
    disabled,
    ...rest
  },
  ref,
) {
  const id = useId();
  const idMensagem = `${id}-mensagem`;
  const temMensagem = Boolean(erro || dica);

  return (
    <div
      className={[
        "mb-field",
        `mb-field--${tamanho}`,
        erro ? "mb-field--erro" : "",
        disabled ? "mb-field--desabilitado" : "",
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

      <div className="mb-field__control mb-field__control--selecao">
        <select
          {...rest}
          id={id}
          ref={ref}
          disabled={disabled}
          className="mb-field__input mb-select__campo"
          aria-invalid={erro ? true : undefined}
          aria-describedby={temMensagem ? idMensagem : undefined}
          aria-required={obrigatorio || undefined}
        >
          {vazio !== undefined ? <option value="">{vazio}</option> : null}
          {opcoes.map((opcao) => (
            <option key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo}
            </option>
          ))}
        </select>
        {/* A seta é do desenho, não da informação: o `<select>` já anuncia as
            opções e o valor para quem usa leitor de tela. */}
        <span className="mb-field__sufixo mb-select__seta" aria-hidden="true">
          <svg viewBox="0 0 16 16" fill="none">
            <path d="m4 6.5 4 4 4-4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>

      {temMensagem ? (
        <p id={idMensagem} className="mb-field__mensagem" role={erro ? "alert" : undefined}>
          {erro ?? dica}
        </p>
      ) : null}
    </div>
  );
});
