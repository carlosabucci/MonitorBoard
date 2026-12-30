import type { ReactNode } from "react";

/**
 * CabecalhoFaixa — a faixa do cabeçalho de todas as telas.
 *
 * No mockup toda tela abre igual: uma faixa branca só, sem filete, com o ícone
 * da tela, o título em 16px, o resumo em 14px e as ações à direita na primeira
 * linha, e a fileira de filtros na segunda. O recuo horizontal é negativo para a
 * faixa encostar nas bordas do painel; o conteúdo dentro dela mantém o recuo.
 */

/**
 * O ícone de grade do cabeçalho. No mockup é o mesmo em todas as telas, então
 * vem por padrão; quem precisar de outro passa `icone`.
 */
export function IconeGrade({ tamanho = 18 }: { tamanho?: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.7" y="3.7" width="6.9" height="6.9" rx="2.6" />
      <rect x="13.4" y="3.7" width="6.9" height="6.9" rx="2.6" />
      <rect x="3.7" y="13.4" width="6.9" height="6.9" rx="2.6" />
      <rect x="13.4" y="13.4" width="6.9" height="6.9" rx="2.6" />
    </svg>
  );
}

export type CabecalhoFaixaProps = {
  icone?: ReactNode;
  titulo: string;
  meta?: ReactNode;
  acoes?: ReactNode;
  /** Fileira de filtros, na segunda linha da mesma faixa. */
  filtros?: ReactNode;
};

export function CabecalhoFaixa({ icone, titulo, meta, acoes, filtros }: CabecalhoFaixaProps) {
  const marca = icone === undefined ? <IconeGrade /> : icone;
  // `<header>` e não `<div>`: é o cabeçalho da tela, e o leitor de tela precisa
  // poder pular direto para ele (#171). Dentro do `<main>` ele não vira
  // `banner` — é o cabeçalho da seção, que é o que a tela é.
  return (
    <header
      style={{
        margin: "0 -22px 0 -21px",
        background: "var(--p-btn, #fff)",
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
          {/* A caixa da marca tem largura fixa de 18px: sem isso, a tela que
              passava ícone de 16px começava o título 2px à esquerda das outras,
              e o título pulava de posição ao trocar de tela. */}
          {marca ? <span style={{ display: "flex", width: 18, justifyContent: "center", color: "var(--p-fraco, #8e8e93)", flex: "0 0 auto", marginRight: 2 }}>{marca}</span> : null}
          {/* `tabIndex={-1}`: o título é o alvo do foco quando a tela abre
              (#170) — focável por programa, fora da ordem do Tab. */}
          <h1
            tabIndex={-1}
            className="mb-cabecalho-titulo"
            style={{ margin: 0, fontSize: 16, fontWeight: 600, color: "var(--p-texto, #1d1d1f)", letterSpacing: "-0.01em" }}
          >
            {titulo}
          </h1>
          {meta ? <span style={{ fontSize: 14, color: "var(--p-suave, #6e6e73)" }}>{meta}</span> : null}
        </div>
        {acoes ? <div style={{ display: "flex", alignItems: "center", gap: 8, flex: "0 0 auto" }}>{acoes}</div> : null}
      </div>
      {filtros ? (
        // A fileira de filtros tem altura fixa (44px = 32 do controle + 12 de
        // respiro, como o topbar do mockup). Antes ela era do tamanho do
        // controle: a tela que usava controle de 28px abria a faixa 4px mais
        // baixa que as outras, e o conteúdo começava mais alto.
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", height: 44, boxSizing: "border-box", padding: "0 22px 12px 21px" }}>{filtros}</div>
      ) : null}
    </header>
  );
}
