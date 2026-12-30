import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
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
    className,
    children,
    onKeyDown,
    ...rest
  },
  ref,
) {
  const classes = [
    "mb-card",
    `mb-card--${variante}`,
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
            {titulo ? <div className="mb-card__titulo">{titulo}</div> : null}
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
