import type { ReactNode } from "react";

/**
 * Segunda leva de variações do cartão de número — todas **sem gráfico**.
 * Cada uma muda o arranjo de verdade: posição e corpo do número, ícone,
 * alinhamento, selo e rodapé. Dados de exemplo, marcados como exemplo.
 */
const base: React.CSSProperties = {
  background: "var(--p-painel, #fff)",
  border: "1px solid var(--p-linha, #ececef)",
  borderRadius: 12,
  padding: "16px 18px",
  height: 79,
  display: "flex",
  minWidth: 0,
};

const titulo = (_t: string, extra?: React.CSSProperties): React.CSSProperties => ({
  fontSize: 13,
  fontWeight: 500,
  color: "var(--p-suave, #6e6e73)",
  ...extra,
});

const numero = (extra?: React.CSSProperties): React.CSSProperties => ({
  fontSize: 24,
  fontWeight: 600,
  letterSpacing: "-0.03em",
  color: "var(--p-texto, #1d1d1f)",
  ...extra,
});

function Selo({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        fontSize: 10.5,
        fontWeight: 700,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        color: "var(--p-verde, #0f7a4f)",
        background: "var(--p-verde-claro, #e8f3ee)",
        borderRadius: 6,
        padding: "2px 6px",
      }}
    >
      {children}
    </span>
  );
}

function Ponto({ cor }: { cor: string }) {
  return <span style={{ width: 8, height: 8, borderRadius: 999, background: cor, display: "inline-block" }} aria-hidden="true" />;
}

const VARIANTOES: { n: number; nome: string; render: (t: string, v: string) => ReactNode }[] = [
  {
    n: 7,
    nome: "Número grande à esquerda, título em cima",
    render: (t, v) => (
      <div style={{ ...base, flexDirection: "column", justifyContent: "center", gap: 2 }}>
        <span style={titulo(t)}>{t}</span>
        <span style={numero({ fontSize: 28 })}>{v}</span>
      </div>
    ),
  },
  {
    n: 8,
    nome: "Ícone em círculo à esquerda",
    render: (t, v) => (
      <div style={{ ...base, alignItems: "center", gap: 12 }}>
        <span style={{ width: 34, height: 34, borderRadius: 999, background: "var(--p-inset, #f4f4f5)", display: "grid", placeItems: "center", flex: "0 0 auto" }}>
          <Ponto cor="var(--p-verde, #0f7a4f)" />
        </span>
        <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <span style={titulo(t)}>{t}</span>
          <span style={numero({ fontSize: 20 })}>{v}</span>
        </span>
      </div>
    ),
  },
  {
    n: 9,
    nome: "Tudo centralizado",
    render: (t, v) => (
      <div style={{ ...base, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 }}>
        <span style={titulo(t, { fontSize: 12.5 })}>{t}</span>
        <span style={numero({ fontSize: 26 })}>{v}</span>
      </div>
    ),
  },
  {
    n: 10,
    nome: "Título com selo",
    render: (t, v) => (
      <div style={{ ...base, flexDirection: "column", justifyContent: "center", gap: 4 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={titulo(t)}>{t}</span>
          <Selo>novo</Selo>
        </span>
        <span style={numero({ fontSize: 22 })}>{v}</span>
      </div>
    ),
  },
  {
    n: 11,
    nome: "Rodapé com divisória",
    render: (t, v) => (
      <div style={{ ...base, flexDirection: "column", justifyContent: "space-between", paddingBottom: 12 }}>
        <span style={titulo(t, { fontSize: 12.5 })}>{t}</span>
        <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", borderTop: "1px solid var(--p-linha, #ececef)", paddingTop: 8 }}>
          <span style={numero({ fontSize: 20 })}>{v}</span>
          <span style={{ fontSize: 11.5, color: "var(--p-fraco, #727278)" }}>exemplo</span>
        </span>
      </div>
    ),
  },
  {
    n: 12,
    nome: "Valor à esquerda, título à direita",
    render: (t, v) => (
      <div style={{ ...base, alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <span style={numero({ fontSize: 26 })}>{v}</span>
        <span style={titulo(t, { textAlign: "right", fontSize: 12.5, maxWidth: "58%" })}>{t}</span>
      </div>
    ),
  },
  {
    n: 13,
    nome: "Faixa colorida à esquerda",
    render: (t, v) => (
      <div style={{ ...base, padding: 0, overflow: "hidden" }}>
        <span style={{ width: 4, background: "var(--p-verde, #0f7a4f)", flex: "0 0 auto" }} aria-hidden="true" />
        <span style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 2, padding: "0 16px", minWidth: 0 }}>
          <span style={titulo(t, { fontSize: 12.5 })}>{t}</span>
          <span style={numero({ fontSize: 22 })}>{v}</span>
        </span>
      </div>
    ),
  },
  {
    n: 14,
    nome: "Rótulo em caixa alta, número grande",
    render: (t, v) => (
      <div style={{ ...base, flexDirection: "column", justifyContent: "center", gap: 2, background: "var(--p-inset, #f4f4f5)", border: "1px solid transparent" }}>
        <span style={titulo(t, { fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" })}>{t}</span>
        <span style={numero({ fontSize: 27 })}>{v}</span>
      </div>
    ),
  },
];

const TITULOS: [string, string][] = [
  ["Candidatos ativos", "26"],
  ["Tempo médio de fechamento", "18 dias"],
  ["Em entrevista", "2"],
  ["Propostas abertas", "1"],
];

export function CartoesVariacoes2({ somente }: { somente?: number } = {}) {
  const lista = somente ? VARIANTOES.filter((v) => v.n === somente) : VARIANTOES;
  return (
    <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16, background: "var(--casca-conteudo, var(--p-conteudo, #f9f9f9))", minHeight: "100vh" }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, color: "var(--p-texto, #1d1d1f)" }}>Cartão de número — segunda leva (sem gráfico)</h1>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--p-suave, #6e6e73)" }}>
          {somente ? `Variação ${somente}, 79px de altura.` : "Oito arranjos diferentes, todos com 79px de altura."} Números de <strong>exemplo</strong>, só para ver o encaixe.
        </p>
      </div>

      {lista.map((variacao) => (
        <div key={variacao.n} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--p-texto, #1d1d1f)" }}>
            {variacao.n} · {variacao.nome}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
            {TITULOS.map(([t, v]) => (
              <div key={t}>{variacao.render(t, v)}</div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
