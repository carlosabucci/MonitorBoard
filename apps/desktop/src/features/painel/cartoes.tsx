import type { CSSProperties, ReactNode } from "react";

/**
 * Cartões da Visão geral, extraídos para serem usados em todas as telas.
 *
 * A regra veio do dono do produto: o cartão de qualquer tela é o mesmo da Visão
 * geral — fundo, borda, raio, tipografia e a posição do título e do valor. Onde
 * o mockup de uma tela divergir deste cartão, vale este.
 *
 * O sparkline só aparece quando existe série de verdade; sem série, o cartão de
 * número fica só com título e valor (sparkline inventada não entra).
 */

const T = {
  texto: "var(--p-texto, #1d1d1f)",
  linha: "var(--p-linha, #ececef)",
  verde: "var(--p-verde, #0f7a4f)",
  pontilhado: "var(--p-pontilhado, #cfcfd4)",
};

/** Superfície de painel: a mesma da Visão geral. */
export const cartaoPainel: CSSProperties = {
  background: "var(--p-painel, #fff)",
  border: `1px solid ${T.linha}`,
  borderRadius: 12,
  padding: "18px 18px",
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
};

export function CartaoPainel({
  titulo,
  subtitulo,
  acoes,
  children,
  style,
}: {
  titulo?: ReactNode;
  subtitulo?: ReactNode;
  acoes?: ReactNode;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div style={{ ...cartaoPainel, ...style }}>
      {(titulo || acoes) && (
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            {titulo ? (
              <div style={{ fontSize: 15, fontWeight: 600, color: T.texto, letterSpacing: "-0.01em" }}>{titulo}</div>
            ) : null}
            {subtitulo ? (
              <div style={{ fontSize: 12, color: "var(--p-suave, #6e6e73)", marginTop: 3 }}>{subtitulo}</div>
            ) : null}
          </div>
          {acoes ? <div style={{ display: "flex", alignItems: "center", gap: 6 }}>{acoes}</div> : null}
        </div>
      )}
      {children}
    </div>
  );
}

/** Sparkline a partir de números reais. Sem série, não desenha nada. */
export function FaiscaSerie({ valores, cor = T.verde }: { valores: number[]; cor?: string }) {
  if (valores.length < 2) return null;
  const largura = 92;
  const altura = 26;
  const max = Math.max(...valores, 1);
  const min = Math.min(...valores, 0);
  const faixa = max - min || 1;
  const pontos = valores.map((v, i) => {
    const x = (i / (valores.length - 1)) * largura;
    const y = altura - ((v - min) / faixa) * altura;
    return [x, y] as const;
  });
  const caminho = pontos.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

  return (
    <svg
      width="64"
      height="27"
      viewBox={`0 0 ${largura} ${altura}`}
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      style={{ flex: "0 0 auto", position: "relative", top: 13 }}
    >
      <path d={caminho} stroke={cor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Cartão de número: título com sublinhado pontilhado, valor abaixo, faísca à direita. */
export function CartaoNumero({
  titulo,
  valor,
  nota,
  serie,
}: {
  titulo: string;
  valor: ReactNode;
  nota?: string;
  serie?: number[];
}) {
  return (
    <div
      style={{
        ...cartaoPainel,
        padding: "0 18px 0 23px",
        height: 79,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        position: "relative",
      }}
    >
      {/* Área do título com altura fixa de duas linhas: cartão com título curto e
          cartão com título longo ficam com o valor exatamente na mesma altura. */}
      <div style={{ minWidth: 0, flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", height: "100%" }}>
        <div style={{ height: 38, display: "flex", alignItems: "flex-start", overflow: "hidden" }}>
          <span
            style={{
              display: "inline-block",
              maxWidth: "100%",
              fontSize: 18.6,
              fontWeight: 500,
              lineHeight: "19px",
              color: T.texto,
              letterSpacing: "-0.005em",
              borderBottom: `1px dotted ${T.pontilhado}`,
              paddingBottom: 1,
            }}
          >
            {titulo}
          </span>
        </div>
        <div style={{ fontSize: 17, fontWeight: 500, lineHeight: "20px", color: T.texto }}>{valor}</div>
      </div>
      {serie && serie.length > 1 ? <FaiscaSerie valores={serie} /> : null}
      {/* A nota não entra no fluxo: se entrasse, empurraria título e valor. */}
      {nota ? (
        <span style={{ position: "absolute", right: 18, bottom: 5, fontSize: 10.5, color: "var(--p-fraco, #727278)" }}>
          {nota}
        </span>
      ) : null}
    </div>
  );
}
