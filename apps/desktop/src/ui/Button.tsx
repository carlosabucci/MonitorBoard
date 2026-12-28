import type { CSSProperties, ReactNode } from "react";

/**
 * Button — o botão do mockup, em duas variantes.
 *
 * Primário: pílula escura com brilho de 1px no topo e sombra curta embaixo.
 * Secundário: pílula branca com borda fina e a mesma sombra curta.
 * O ícone entra como SVG separado (nunca como caractere de texto) e a fonte é
 * herdada do documento — sem isso o <button> cai no Arial do sistema.
 */

type Props = {
  children: ReactNode;
  variante?: "primario" | "secundario";
  icone?: ReactNode;
  onClick?: () => void;
  style?: CSSProperties;
  type?: "button" | "submit";
};

const base: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 7,
  height: 32,
  padding: "0 14.5px",
  borderRadius: 999,
  border: "none",
  cursor: "pointer",
  fontFamily: "inherit",
  fontSize: 14.3,
  fontWeight: 500,
  letterSpacing: "-0.01em",
  lineHeight: 1,
  whiteSpace: "nowrap",
  flex: "0 0 auto",
};

const variantes: Record<string, CSSProperties> = {
  primario: {
    padding: "0 17px",
    background: "linear-gradient(180deg, #46464a 0%, #1c1c1f 34%, #121214 100%)",
    color: "var(--p-primario-texto, #ffffff)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.16), inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -3px 5px -2px rgba(255,255,255,0.12), 0 1px 2px rgba(0,0,0,0.32)",
  },
  secundario: {
    background: "var(--p-btn, #ffffff)",
    color: "var(--p-texto, #1d1d1f)",
    border: "1px solid var(--p-btn-borda, #dcdce0)",
    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(0,0,0,0.06)",
  },
};

export function Button({ children, variante = "primario", icone, onClick, style, type = "button" }: Props) {
  return (
    <button type={type} onClick={onClick} style={{ ...base, ...variantes[variante], ...style }}>
      {icone}
      {children}
    </button>
  );
}

/** "+" do Nova tarefa: traço, não caractere. */
export function IconeMais({ cor = "currentColor" }: { cor?: string }) {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M6 1.8v8.4M1.8 6h8.4" stroke={cor} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** Seta circular única do Atualizar (o mockup não tem duas setas). */
export function IconeAtualizar({ cor = "currentColor" }: { cor?: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M13.9 7.4a5.9 5.9 0 1 1-2.6-4.9" stroke={cor} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M14.1 1.4v3.6h-3.6" stroke={cor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
