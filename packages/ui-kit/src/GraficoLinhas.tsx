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
  /** Topo do eixo. Sem ele, o topo é o próximo passo redondo acima do maior valor. */
  topo?: number;
  /**
   * Marcas do eixo. A referência usa cinco no Financeiro (100 · 75 · 50 · 25 · 0)
   * e quatro nos Relatórios (60 · 40 · 20 · 0), então quem desenha escolhe.
   */
  marcas?: number;
  /** Mostra a legenda das séries acima do desenho. */
  legenda?: boolean;
  style?: CSSProperties;
};

/**
 * Passo redondo para o eixo: 1, 2, 2,5, 5 ou 10 vezes uma potência de dez.
 *
 * A referência desenha **quatro** marcas (0, 20, 40, 60 num gráfico que chega a
 * 66), e não cinco. O passo sai daqui para as marcas caírem em número redondo
 * e o topo do desenho ficar no passo seguinte.
 */
function passoRedondo(bruto: number): number {
  const expoente = Math.floor(Math.log10(Math.max(bruto, 1)));
  const base = 10 ** expoente;
  const normalizado = bruto / base;
  const passo = normalizado <= 1 ? 1 : normalizado <= 2 ? 2 : normalizado <= 2.5 ? 2.5 : normalizado <= 5 ? 5 : 10;
  return passo * base;
}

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
  marcas: quantasMarcas = 5,
  legenda = true,
  style,
}: GraficoLinhasProps) {
  const valores = series.flatMap((s) => s.valores);
  const maximo = Math.max(...valores, 1);
  // Quatro marcas: o passo vem do maior valor e o topo do desenho é o passo
  // seguinte, então a linha pode passar da última marca sem sair do desenho,
  // como no mockup.
  // Com quatro marcas o passo é redondo e o topo do desenho é o passo seguinte,
  // então a linha pode passar da última marca sem sair do desenho (é o caso dos
  // Relatórios). Com cinco, o topo é o maior valor arredondado para quatro.
  const passo = quantasMarcas === 4 ? passoRedondo(maximo / 4) : Math.ceil(maximo / 4) * 4;
  const topo = Math.max(topoFixo ?? (quantasMarcas === 4 ? passo * 4 : passo), 1);
  // De cima para baixo, como o eixo é lido.
  const marcas =
    quantasMarcas === 4 && topoFixo === undefined
      ? [3, 2, 1, 0].map((n) => passo * n)
      : Array.from({ length: quantasMarcas }, (_, i) => (topo * (quantasMarcas - 1 - i)) / (quantasMarcas - 1));
  const larguraPlot = LARGURA - MARGEM_ESQ - MARGEM_DIR;
  const x = (i: number) =>
    MARGEM_ESQ + (rotulos.length === 1 ? larguraPlot / 2 : (i / Math.max(rotulos.length - 1, 1)) * larguraPlot);
  const y = (valor: number) => altura - (valor / topo) * (altura - TOPO);
  // Curva e não reta: o mockup desenha cada trecho como uma cúbica com os dois
  // controles no meio do trecho, na altura de cada ponta (`M40 124.5 C72.3
  // 124.5 72.3 113.5 104.5 113.5`). É o que dá o platô em cada ponto.
  const caminho = (serie: SerieLinha) => {
    const pontos = serie.valores.map((valor, i) => [x(i), y(valor)] as const);
    if (pontos.length === 0) return "";
    return pontos.slice(1).reduce((d, [px, py], i) => {
      const [ax, ay] = pontos[i];
      const meio = ((ax + px) / 2).toFixed(1);
      return `${d} C${meio},${ay.toFixed(1)} ${meio},${py.toFixed(1)} ${px.toFixed(1)},${py.toFixed(1)}`;
    }, `M${pontos[0][0].toFixed(1)},${pontos[0][1].toFixed(1)}`);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, ...style }}>
      <svg
        width="100%"
        viewBox={`0 0 ${LARGURA} ${altura + 24}`}
        role="img"
        aria-label={rotulo}
        style={{ maxWidth: "100%" }}
      >
        {marcas.map((valor, i) => {
          const linhaY = y(valor);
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


        {rotulos.map((textoRotulo, i) => (
          <text key={textoRotulo} x={x(i)} y={altura + 16} textAnchor="middle" fontSize={11} fill="var(--p-fraco, var(--mb-text-3))">
            {textoRotulo}
          </text>
        ))}
      </svg>
      {legenda ? (
        // `.legend{justify-content:center;margin-top:8px}` no app.css: embaixo do
        // desenho e centralizada.
        <div style={{ display: "flex", gap: 16, fontSize: 12, justifyContent: "center", marginTop: -2, color: "var(--p-suave, var(--mb-text-2))" }}>
          {series.map((serie) => (
            <span key={serie.nome} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: serie.cor }} aria-hidden="true" />
              {serie.nome}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
