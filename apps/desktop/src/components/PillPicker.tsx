import { useId, type ReactElement } from "react";

/**
 * Seletor de pílulas do formulário de tarefa (#175).
 *
 * Antes vivia dentro do `App.tsx` como uma fileira de botões soltos: sem grupo,
 * sem estado anunciado e sem teste. Aqui é uma escolha única de verdade —
 * `radiogroup` com um `radio` por opção — porque leitor de tela anuncia
 * "Categoria, grupo de opções, 3 de 5, selecionado" em vez de só ler o rótulo.
 *
 * O desenho é o mesmo: as medidas continuam inline, tiradas do mockup.
 */
export type OpcaoPilula<T extends string> = {
  key: T;
  label: string;
  color?: string;
  bg?: string;
  svgIcon?: ReactElement;
};

export type PillPickerProps<T extends string> = {
  label: string;
  options: OpcaoPilula<T>[];
  value: T;
  onChange: (v: T) => void;
};

export function PillPicker<T extends string>({ label, options, value, onChange }: PillPickerProps<T>) {
  // `useId` porque o mesmo seletor aparece mais de uma vez no formulário
  // (categoria e prioridade): o nome do grupo não pode ser um id fixo.
  const idRotulo = useId();

  return (
    <div className="mf">
      <span className="mf-label" id={idRotulo}>{label}</span>
      <div
        role="radiogroup"
        aria-labelledby={idRotulo}
        style={{
          display: "flex", flexWrap: "wrap", gap: 6, padding: "9px 10px",
          background: "var(--surface-inset)", borderRadius: 10,
          border: "1.5px solid var(--input-border)",
        }}
      >
        {options.map((o) => {
          const ativo = value === o.key;
          return (
            <button
              key={o.key}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => onChange(o.key)}
              style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "5px 11px", borderRadius: 20, border: "none",
                cursor: "pointer", fontSize: 12.5, fontWeight: ativo ? 700 : 500,
                fontFamily: "var(--font)",
                background: ativo ? (o.bg || "var(--blue-tint)") : "transparent",
                color: ativo ? (o.color || "var(--blue)") : "var(--text3)",
                boxShadow: ativo
                  ? `0 0 0 1.5px ${o.color || "var(--blue)"}40, inset 0 1px 0 rgba(255,255,255,0.25)`
                  : "none",
                transition: "all 0.16s cubic-bezier(0.2,0.8,0.2,1)",
                transform: ativo ? "scale(1.04)" : "scale(1)",
              }}
            >
              {o.svgIcon && (
                <span aria-hidden="true" style={{ display: "flex", alignItems: "center", opacity: ativo ? 1 : 0.55 }}>
                  {o.svgIcon}
                </span>
              )}
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
