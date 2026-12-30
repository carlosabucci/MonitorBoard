export type BarraProgressoProps = {
  pct: number;
  /** Distância acima da barra, em px. */
  mt?: number;
  /** Cor do preenchimento; sem ela usa o verde do painel. */
  cor?: string;
  /** Altura da barra em px (6 é o padrão do painel). */
  altura?: number;
};

/**
 * Barra de progresso do painel: trilho claro, preenchimento arredondado e nada
 * de animação — no mockup ela é estática.
 */
export function BarraProgresso({ pct, mt = 6, cor, altura = 6 }: BarraProgressoProps) {
  return (
    <div style={{ height: altura, borderRadius: 999, background: "var(--p-trilho, #eceef0)", overflow: "hidden", marginTop: mt }}>
      <div style={{ width: `${pct}%`, height: "100%", background: cor ?? "var(--p-verde, #0f7a4f)", borderRadius: 999 }} />
    </div>
  );
}
