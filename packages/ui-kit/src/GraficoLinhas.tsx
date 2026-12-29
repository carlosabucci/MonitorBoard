import type { CSSProperties } from "react";

/**
 * Gráfico de linhas para séries curtas (seis a doze pontos): receita e despesa
 * por mês no financeiro, tarefas concluídas por semana nos relatórios.
 *
 * Fica no kit porque as duas telas desenhavam o mesmo SVG à mão. Não conhece
 * dado de tela: recebe rótulos, séries e um formatador de eixo.
 */

export type SerieLinha = {
  nome: string;
  /** Um valor por rótulo, na mesma ordem. */
  valores: number[];
  cor: string;
  /** Linha tracejada para a série de comparação. */
  tracejada?: boolean;
};

export type GraficoLinhasProps = {
  rotulos: string[];
  series: SerieLinha[];
  /** Nome acessível do gráfico. */
  rotulo: string;
  /** Altura da área de desenho, sem os rótulos de baixo. */
  altura?: number;
  /** Converte o valor da marca do eixo no texto mostrado. */
  formatarEixo?: (valor: number) => string;
  /** Topo do eixo. Sem ele, o topo é o maior valor arredondado para 4 marcas. */
  topo?: number;
  /** Mostra a legenda das séries acima do desenho. */
  legenda?: boolean;
  style?: CSSProperties;
};

const LARGURA = 720;
const MARGEM_ESQ = 44;
const MARGEM_DIR = 18;
const TOPO = 8;

export function GraficoLinhas({
  rotulos,
  series,
  rotulo,
  altura = 170,
  formatarEixo = (valor) => String(Math.round(valor)),
  topo: topoFixo,
  legenda = true,
  style,
}: GraficoLinhasProps) {
  const valores = series.flatMap((s) => s.valores);
  const maximo = Math.max(...valores, 1);
  // Topo múltiplo de 4 para as cinco marcas caírem em números redondos.
  const topo = Math.max(topoFixo ?? Math.ceil(maximo / 4) * 4, 4);
  const larguraPlot = LARGURA - MARGEM_ESQ - MARGEM_DIR;
  const x = (i: number) =>
    MARGEM_ESQ + (rotulos.length === 1 ? larguraPlot / 2 : (i / Math.max(rotulos.length - 1, 1)) * larguraPlot);
  const y = (valor: number) => altura - (valor / topo) * (altura - TOPO);
  const caminho = (serie: SerieLinha) =>
    serie.valores.map((valor, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(valor).toFixed(1)}`).join(" ");
  const marcas = [0, 0.25, 0.5, 0.75, 1].map((fracao) => topo * (1 - fracao));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, ...style }}>
      {legenda ? (
        <div style={{ display: "flex", gap: 14, fontSize: 12, color: "var(--p-suave, var(--mb-text-2))" }}>
          {series.map((serie) => (
            <span key={serie.nome} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 9, height: 9, borderRadius: 2, background: serie.cor }} aria-hidden="true" />
              {serie.nome}
            </span>
          ))}
        </div>
      ) : null}

      <svg
        width="100%"
        viewBox={`0 0 ${LARGURA} ${altura + 24}`}
        role="img"
        aria-label={rotulo}
        style={{ maxWidth: "100%" }}
      >
        {marcas.map((valor, i) => {
          const linhaY = TOPO + ((altura - TOPO) / 4) * i;
          return (
            <g key={i}>
              <line x1={MARGEM_ESQ} x2={LARGURA} y1={linhaY} y2={linhaY} stroke="var(--p-linha, var(--mb-border))" strokeWidth={1} />
              <text x={MARGEM_ESQ - 10} y={linhaY + 4} textAnchor="end" fontSize={11} fill="var(--p-fraco, var(--mb-text-3))">
                {formatarEixo(valor)}
              </text>
            </g>
          );
        })}

        {series.map((serie, indice) => (
          <path
            key={serie.nome}
            d={caminho(serie)}
            fill="none"
            stroke={serie.cor}
            strokeWidth={serie.tracejada ? 1.8 : 2}
            strokeDasharray={serie.tracejada ? "4 4" : undefined}
            /* #53: a linha se desenha; a tracejada entra por fade, um pouco
               depois, para não competir com o traço que está andando. */
            pathLength={serie.tracejada ? undefined : 1}
            className={serie.tracejada ? "mb-traco-fade" : "mb-traco-desenho"}
            style={{ animationDelay: `${indice * 90}ms` }}
          />
        ))}

        {series[0]?.valores.map((valor, i) => (
          <circle
            key={rotulos[i] ?? i}
            cx={x(i)}
            cy={y(valor)}
            r={3.2}
            fill="var(--p-painel, var(--mb-surface))"
            stroke={series[0].cor}
            strokeWidth={2}
            className="mb-traco-fade"
            style={{ animationDelay: "520ms" }}
          />
        ))}

        {rotulos.map((textoRotulo, i) => (
          <text key={textoRotulo} x={x(i)} y={altura + 16} textAnchor="middle" fontSize={11} fill="var(--p-fraco, var(--mb-text-3))">
            {textoRotulo}
          </text>
        ))}
      </svg>
    </div>
  );
}
