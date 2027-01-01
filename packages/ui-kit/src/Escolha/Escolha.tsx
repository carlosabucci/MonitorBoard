import { type InputHTMLAttributes, type ReactNode, useId } from "react";
import "./escolha.css";

type BaseProps = {
  /** O que a escolha significa. */
  rotulo: ReactNode;
  /** Linha de apoio abaixo do rótulo. */
  descricao?: string;
  marcado: boolean;
  aoMudar: (marcado: boolean) => void;
  desabilitado?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "checked" | "onChange" | "id">;

export type CheckboxProps = BaseProps;

/**
 * Opção de escolha única.
 *
 * `name` é obrigatório porque é ele que faz duas opções serem **a mesma**
 * escolha: sem nome, cada radio é um grupo de um, as setas não navegam entre
 * elas e o leitor de tela anuncia cada uma como se fosse independente.
 */
export type RadioProps = BaseProps & { name: string };

/**
 * Caixa de seleção e opção de escolha única, com o desenho do kit (#871).
 *
 * O nativo muda de forma e de tamanho em cada navegador e, no formulário de
 * importação, ficava do lado de campos de 32px com outra métrica. Aqui o
 * marcador é desenhado por nós (16px, borda de 1px, acento quando marcado) e o
 * `<input>` de verdade continua embaixo dele: foco, teclado, leitor de tela e
 * envio de formulário seguem sendo os do navegador.
 */
function Escolha({ tipo, rotulo, descricao, marcado, aoMudar, desabilitado, ...rest }: BaseProps & { tipo: "checkbox" | "radio" }) {
  const id = useId();
  const idDescricao = `${id}-descricao`;

  return (
    <label
      className={["mb-escolha", desabilitado ? "mb-escolha--desabilitado" : ""].filter(Boolean).join(" ")}
      htmlFor={id}
    >
      <input
        {...rest}
        id={id}
        type={tipo}
        className="mb-escolha__marcador"
        checked={marcado}
        disabled={desabilitado}
        onChange={(evento) => aoMudar(evento.target.checked)}
        aria-describedby={descricao ? idDescricao : undefined}
      />
      <span className="mb-escolha__texto">
        <span className="mb-escolha__rotulo">{rotulo}</span>
        {descricao ? (
          <span id={idDescricao} className="mb-escolha__descricao">
            {descricao}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export function Checkbox(props: CheckboxProps) {
  return <Escolha {...props} tipo="checkbox" />;
}

export function Radio(props: RadioProps) {
  return <Escolha {...props} tipo="radio" />;
}
