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
  // No escuro o mockup inverte o primário: fundo claro e texto escuro
  // (`[data-theme="dark"] .btn.primary`). Os três tokens deixam a inversão no
  // tema, sem a tela precisar saber qual é o tema.
  primario: {
    padding: "0 15.5px",
    background: "var(--p-primario-fundo, linear-gradient(180deg, #3d3d40 0%, #17171a 50%, #0d0d0f 100%))",
    color: "var(--p-primario-texto, #ffffff)",
    border: "1px solid var(--p-primario-borda, transparent)",
    boxShadow: "var(--p-primario-sombra, inset 0 0 0 1px #141416, inset 0 0 0 2px #3e3e3e, inset 0 -5px 7px -3px rgba(255,255,255,0.18), 0 1px 2px rgba(0,0,0,0.30))",
  },

  secundario: {
    background: "var(--p-btn, #ffffff)",
    color: "var(--p-texto, #17171a)",
    border: "1px solid var(--p-btn-borda, #d4d4d8)",
    boxShadow: "var(--p-btn-sombra, inset 0 1px 0 rgba(255,255,255,0.9), 0 1px 2px rgba(0,0,0,0.06))",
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
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M13.9 7.4a5.9 5.9 0 1 1-2.6-4.9" stroke={cor} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M14.1 1.4v3.6h-3.6" stroke={cor} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
