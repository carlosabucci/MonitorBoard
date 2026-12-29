import type { ReactNode } from "react";

/**
 * CabecalhoFaixa — a faixa do cabeçalho de todas as telas.
 *
 * No mockup toda tela abre igual: uma faixa da cor da superfície, com o ícone
 * da tela, o título em 16px, o resumo em 14px e as ações à direita, separada do
 * conteúdo por uma linha de ponta a ponta. O recuo horizontal é negativo para a
 * faixa encostar nas bordas do painel; o conteúdo dentro dela mantém o recuo.
 */

export type CabecalhoFaixaProps = {
  icone?: ReactNode;
  titulo: string;
  meta?: ReactNode;
  acoes?: ReactNode;
};

export function CabecalhoFaixa({ icone, titulo, meta, acoes }: CabecalhoFaixaProps) {
  return (
    <div
      style={{
        margin: "0 -22px 0 -21px",
        background: "var(--p-btn, #fff)",
        borderBottom: "1px solid var(--p-linha, #ececef)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          minHeight: 56,
          padding: "0 22px 0 21px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          {icone ? <span style={{ display: "flex", color: "var(--p-fraco, #8e8e93)", flex: "0 0 auto", marginRight: 2 }}>{icone}</span> : null}
          <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: "var(--p-texto, #1d1d1f)", letterSpacing: "-0.01em" }}>{titulo}</h1>
          {meta ? <span style={{ fontSize: 14, color: "var(--p-suave, #6e6e73)" }}>{meta}</span> : null}
        </div>
        {acoes ? <div style={{ display: "flex", alignItems: "center", gap: 8 }}>{acoes}</div> : null}
      </div>
    </div>
  );
}
