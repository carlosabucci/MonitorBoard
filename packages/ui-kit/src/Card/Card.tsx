import { forwardRef, useId, type HTMLAttributes, type ReactNode } from "react";
import "./card.css";

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  /** `kpi` fixa a altura em 86px, para os cartões de número ficarem alinhados na grade. */
  variante?: "padrao" | "kpi";
  /** Só cartão clicável levanta no hover e ganha foco; cartão de conteúdo não se mexe. */
  interativo?: boolean;
  /** Linha de título do cartão. */
  titulo?: ReactNode;
  /** Texto de apoio abaixo do título. */
  subtitulo?: ReactNode;
  /** Ações no canto superior direito (⋯, link, botão pequeno). */
  acoes?: ReactNode;
  /** Enquanto carrega, o conteúdo some e fica o brilho, sem mudar a altura. */
  carregando?: boolean;
  desabilitado?: boolean;
  /**
   * Respiro interno. `md` é o padrão (16px, o do mockup); `sm` (12px) para
   * cartão dentro de cartão ou em coluna estreita; `none` quando quem usa já
   * desenha o próprio padding (tabela ou lista sangrando até a borda).
   */
  padding?: "none" | "sm" | "md";
  /**
   * Fundo. `surface` é o cartão branco do design; `surface-2` é o cartão
   * apoiado dentro de outro bloco, um degrau acima do canvas.
   */
  tom?: "surface" | "surface-2";
};

/**
 * Cartão do design aprovado: borda de 1px, raio 12, sem sombra em repouso.
 *
 * A sombra só existe no hover, e é baixa: o cartão levanta 1px e projeta uma
 * sombra curta. Em repouso a separação vem da borda, como no painel de
 * referência — sombra em repouso em 16 telas vira ruído.
 *
 * Cartão de conteúdo não é clicável e não deve reagir ao mouse: `interativo`
 * é opt-in, e quando liga ele também entra na ordem de tabulação e responde ao
 * teclado (Enter e Espaço disparam o mesmo `onClick`).
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  {
    variante = "padrao",
    interativo = false,
    titulo,
    subtitulo,
    acoes,
    carregando = false,
    desabilitado = false,
    padding = "md",
    tom = "surface",
    className,
    children,
    onKeyDown,
    ...rest
  },
  ref,
) {
  const idTitulo = useId();
  const tituloNaTela = Boolean(titulo);
  const classes = [
    "mb-card",
    `mb-card--${variante}`,
    `mb-card--pad-${padding}`,
    tom === "surface-2" ? "mb-card--tom-surface-2" : "",
    interativo ? "mb-card--interativo" : "",
    carregando ? "mb-card--carregando" : "",
    desabilitado ? "mb-card--desabilitado" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      ref={ref}
      className={classes}
      role={interativo ? "button" : undefined}
      // Cartão interativo é um botão: sem `aria-labelledby` ele seria "button"
      // sem nome, porque o texto do título está num div, não no conteúdo do
      // botão. O nome vem do título que já está na tela.
      aria-labelledby={interativo && tituloNaTela ? idTitulo : undefined}
      tabIndex={interativo && !desabilitado ? 0 : undefined}
      aria-disabled={desabilitado || undefined}
      aria-busy={carregando || undefined}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (!interativo || desabilitado || !rest.onClick) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          (rest.onClick as unknown as (ev: unknown) => void)(e);
        }
      }}
      {...rest}
    >
      {titulo || subtitulo || acoes ? (
        <div className="mb-card__topo">
          <div className="mb-card__titulos">
            {titulo ? <div className="mb-card__titulo" id={idTitulo}>{titulo}</div> : null}
            {subtitulo ? <div className="mb-card__subtitulo">{subtitulo}</div> : null}
          </div>
          {acoes ? <div className="mb-card__acoes">{acoes}</div> : null}
        </div>
      ) : null}

      <div className="mb-card__corpo">{children}</div>
      {carregando ? <span className="mb-card__brilho" aria-hidden="true" /> : null}
    </div>
  );
});
