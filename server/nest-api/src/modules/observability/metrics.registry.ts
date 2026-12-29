import { Injectable } from '@nestjs/common';

export type Labels = Record<string, string>;

interface Series {
  labels: Labels;
  value: number;
}

interface HistogramSeries {
  labels: Labels;
  buckets: number[];
  counts: number[];
  sum: number;
  count: number;
}

/** Baldes de latência em segundos. Cobrem de 10 ms a 10 s, que é a faixa desta API. */
export const DURATION_BUCKETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

function seriesKey(labels: Labels): string {
  return Object.keys(labels)
    .sort()
    .map(name => `${name}="${labels[name]}"`)
    .join(',');
}

function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

function renderLabels(labels: Labels, extra?: [string, string]): string {
  const pairs = Object.keys(labels)
    .sort()
    .map(name => `${name}="${escapeLabelValue(labels[name])}"`);

  if (extra) pairs.push(`${extra[0]}="${escapeLabelValue(extra[1])}"`);

  return pairs.length ? `{${pairs.join(',')}}` : '';
}

/**
 * Métricas de API (#191) no formato que o Prometheus lê.
 *
 * Em memória e sem dependência nova, de propósito: a API é uma instância só no Render, e um
 * cliente de métricas inteiro por causa de três contadores é peso sem retorno. Quando houver mais
 * de uma instância, o lugar de agregar é o coletor, não este registro.
 *
 * A cardinalidade é limitada pelo rótulo `route`, que vem do template da rota (`/tasks/:id`), nunca
 * do caminho com id — caminho com id criaria uma série nova por registro.
 */
@Injectable()
export class MetricsRegistry {
  private readonly counters = new Map<string, Map<string, Series>>();
  private readonly histograms = new Map<string, Map<string, HistogramSeries>>();

  increment(name: string, labels: Labels = {}, value = 1): void {
    const bySeries = this.counters.get(name) ?? new Map<string, Series>();
    const key = seriesKey(labels);
    const current = bySeries.get(key) ?? { labels, value: 0 };
    current.value += value;
    bySeries.set(key, current);
    this.counters.set(name, bySeries);
  }

  observe(name: string, value: number, labels: Labels = {}): void {
    const bySeries = this.histograms.get(name) ?? new Map<string, HistogramSeries>();
    const key = seriesKey(labels);
    const current = bySeries.get(key) ?? {
      labels,
      buckets: [...DURATION_BUCKETS],
      counts: DURATION_BUCKETS.map(() => 0),
      sum: 0,
      count: 0,
    };

    const bucketIndex = current.buckets.findIndex(bound => value <= bound);
    if (bucketIndex >= 0) current.counts[bucketIndex] += 1;

    current.sum += value;
    current.count += 1;
    bySeries.set(key, current);
    this.histograms.set(name, bySeries);
  }

  counterValue(name: string, labels: Labels = {}): number {
    return this.counters.get(name)?.get(seriesKey(labels))?.value ?? 0;
  }

  /** Soma de um contador em todas as séries que casam com o filtro. Usado pelas regras de alerta. */
  totalDoContador(nome: string, casar: (labels: Labels) => boolean = () => true): number {
    let total = 0;
    for (const serie of this.counters.get(nome)?.values() ?? []) {
      if (casar(serie.labels)) total += serie.value;
    }
    return total;
  }

  /**
   * Quantil aproximado de um histograma, agregando todas as séries: devolve o teto do balde onde o
   * quantil cai. Aproximação é o que um histograma de baldes fixos oferece, e para alerta basta:
   * a pergunta é "passou de 2 s?", não "quanto foi exatamente".
   */
  quantil(nome: string, quantil: number, casar: (labels: Labels) => boolean = () => true): number | null {
    const series = [...(this.histograms.get(nome)?.values() ?? [])].filter((serie) => casar(serie.labels));
    if (series.length === 0) return null;

    const total = series.reduce((soma, serie) => soma + serie.count, 0);
    if (total === 0) return null;

    const baldes = series[0].buckets;
    const contagemPorBalde = baldes.map((_limite, indice) =>
      series.reduce((soma, serie) => soma + serie.counts[indice], 0),
    );

    const alvo = Math.ceil(total * quantil);
    let acumulado = 0;

    for (let indice = 0; indice < baldes.length; indice += 1) {
      acumulado += contagemPorBalde[indice];
      if (acumulado >= alvo) return baldes[indice];
    }

    return baldes[baldes.length - 1];
  }

  /** Rotas distintas que já apareceram num histograma. Usado para avaliar latência por rota. */
  rotasDoHistograma(nome: string): string[] {
    const rotas = new Set<string>();
    for (const serie of this.histograms.get(nome)?.values() ?? []) {
      if (serie.labels.route) rotas.add(serie.labels.route);
    }
    return [...rotas].sort();
  }

  render(): string {
    const lines: string[] = [];

    for (const [name, bySeries] of this.counters) {
      lines.push(`# TYPE ${name} counter`);
      for (const series of bySeries.values()) {
        lines.push(`${name}${renderLabels(series.labels)} ${series.value}`);
      }
    }

    for (const [name, bySeries] of this.histograms) {
      lines.push(`# TYPE ${name} histogram`);
      for (const series of bySeries.values()) {
        let cumulative = 0;
        series.buckets.forEach((bound, index) => {
          cumulative += series.counts[index];
          lines.push(
            `${name}_bucket${renderLabels(series.labels, ['le', String(bound)])} ${cumulative}`,
          );
        });
        lines.push(`${name}_bucket${renderLabels(series.labels, ['le', '+Inf'])} ${series.count}`);
        lines.push(`${name}_sum${renderLabels(series.labels)} ${series.sum}`);
        lines.push(`${name}_count${renderLabels(series.labels)} ${series.count}`);
      }
    }

    return `${lines.join('\n')}\n`;
  }

  /** Só para teste: cada teste começa de um registro vazio. */
  reset(): void {
    this.counters.clear();
    this.histograms.clear();
  }
}
