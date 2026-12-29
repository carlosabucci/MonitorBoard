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
