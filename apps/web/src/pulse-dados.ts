import type { PulseData } from "./api";
import type { CategoriaMes, Kudos, TopReconhecido } from "./Pulse";
import { formatarComFormato } from "./lib/format";

/**
 * Pulse a partir do que a API devolve.
 *
 * `/hr/pulse` entrega os kudos do mês e os agregados. O que não tem fonte no
 * banco vem `null` (categoria do kudo, reações, saúde quando não há pesquisa),
 * e aqui nada disso vira número de exemplo: continua `null` e a tela mostra
 * "indisponível".
 */

export type DadosPulse = {
  kudos: Kudos[];
  categoriasMes: CategoriaMes[] | null;
  totalMes: number;
  topReconhecidos: TopReconhecido[];
  pessoasReconhecidas: number;
  pessoasTotal: number;
  saude: number | null;
  reacoesEnviadas: number | null;
  demonstracao: false;
};

/** Tela sem nada para mostrar: conta zero, listas vazias, o resto indisponível. */
const VAZIO: DadosPulse = {
  kudos: [],
  categoriasMes: null,
  totalMes: 0,
  topReconhecidos: [],
  pessoasReconhecidas: 0,
  pessoasTotal: 0,
  saude: null,
  reacoesEnviadas: null,
  demonstracao: false,
};

/** "agora", "12min", "3h", "2d" e, passando de uma semana, a data curta. */
export function quandoRelativo(iso: string, agora: Date = new Date()): string {
  const quando = new Date(iso);
  const instante = quando.getTime();
  if (Number.isNaN(instante)) return "—";
  const minutos = Math.floor((agora.getTime() - instante) / 60000);
  if (minutos < 1) return "agora";
  if (minutos < 60) return `${minutos}min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `${horas}h`;
  const dias = Math.floor(horas / 24);
  if (dias <= 7) return `${dias}d`;
  return formatarComFormato(quando, { day: "2-digit", month: "short" });
}

export function montarPulse(dados: PulseData | null, agora: Date = new Date()): DadosPulse {
  if (!dados) return VAZIO;
  const agregados = dados.agregados;

  return {
    kudos: (dados.kudos ?? []).map((k) => ({
      id: k.id,
      de: k.giver?.name ?? "—",
      para: k.receiver?.name ?? "—",
      // Categoria, área e reações não existem no schema do kudo.
      area: "",
      categoria: null,
      mensagem: k.message,
      quando: quandoRelativo(k.createdAt, agora),
      reacoes: null,
    })),
    categoriasMes: agregados?.categoriasMes ?? null,
    totalMes: agregados?.totalMes ?? 0,
    topReconhecidos: (agregados?.topReconhecidos ?? []).map((t) => ({
      id: t.id,
      pessoa: t.nome,
      area: "",
      kudos: t.kudos,
    })),
    pessoasReconhecidas: agregados?.pessoasReconhecidas ?? 0,
    pessoasTotal: agregados?.pessoasTotal ?? 0,
    saude: agregados?.saude ?? null,
    reacoesEnviadas: agregados?.reacoesEnviadas ?? null,
    demonstracao: false,
  };
}
