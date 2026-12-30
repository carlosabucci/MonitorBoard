import type { CSSProperties } from "react";

/**
 * Rosca de proporção: mostra como um total se divide em poucas fatias.
 *
 * É o gráfico que a referência de Relatórios usa no card de áreas ("161
 * tarefas" com concluídas, em andamento, a fazer e atrasadas). Fica no kit
 * porque a próxima tela que precisar do mesmo desenho não deve desenhar SVG de
 * novo. Sem fatia com valor, mostra só o anel de fundo.
 */

export type FatiaRosca = {
  rotulo: string;
  valor: number;
  cor: string;
};

export type RoscaProps = {
  fatias: FatiaRosca[];
  /** Texto grande no meio (o total). */
  centro: string;
  /** Legenda embaixo do número do centro. */
  centroNota?: string;
  /** Diâmetro em px. */
  tamanho?: number;
  /** Espessura do anel em px. */
  espessura?: number;
  /** Nome acessível do gráfico. */
  rotulo: string;
  style?: CSSProperties;
};

export function Rosca({
  fatias,
  centro,
  centroNota,
  tamanho = 132,
  espessura = 18,
  rotulo,
  style,
}: RoscaProps) {
  const total = fatias.reduce((soma, f) => soma + Math.max(f.valor, 0), 0);
  const raio = (tamanho - espessura) / 2;
  const circunferencia = 2 * Math.PI * raio;
  let percorrido = 0;

  return (
    <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 6, ...style }}>
      <svg width={tamanho} height={tamanho} viewBox={`0 0 ${tamanho} ${tamanho}`} role="img" aria-label={rotulo}>
        <g transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`}>
          <circle
            cx={tamanho / 2}
            cy={tamanho / 2}
            r={raio}
            fill="none"
            stroke="var(--p-inset, var(--mb-surface-2))"
            strokeWidth={espessura}
          />
          {total > 0
            ? fatias.map((fatia) => {
                const parte = Math.max(fatia.valor, 0) / total;
                const dash = `${parte * circunferencia} ${circunferencia - parte * circunferencia}`;
                const deslocamento = -percorrido * circunferencia;
                percorrido += parte;
                if (parte === 0) return null;
                const ordem = fatias.findIndex((f) => f.rotulo === fatia.rotulo);
                return (
                  /* #53: cada fatia entra na sua vez, na ordem da legenda. */
                  <g key={fatia.rotulo} className="mb-fatia-entra" style={{ animationDelay: `${ordem * 90}ms` }}>
                    <circle
                      cx={tamanho / 2}
                      cy={tamanho / 2}
                      r={raio}
                      fill="none"
                      stroke={fatia.cor}
                      strokeWidth={espessura}
                      strokeDasharray={dash}
                      strokeDashoffset={deslocamento}
                      strokeLinecap="butt"
                    />
                  </g>
                );
              })
            : null}
        </g>
        <text
          x="50%"
          y={centroNota ? "48%" : "52%"}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{ fontSize: 20, fontWeight: 600, fill: "var(--p-texto, var(--mb-text))", letterSpacing: "-0.02em" }}
        >
          {centro}
        </text>
        {centroNota ? (
          <text
            x="50%"
            y="62%"
            textAnchor="middle"
            dominantBaseline="middle"
            style={{ fontSize: 10.5, fill: "var(--p-suave, var(--mb-text-2))" }}
          >
            {centroNota}
          </text>
        ) : null}
      </svg>
    </div>
  );
}
