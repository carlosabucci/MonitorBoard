import type { FinanceHealthStats, FinanceOverview, FinanceTeamPayroll } from "./api";
import type { CategoriaDespesa, Lancamento, MesFinanceiro, PessoaCusto } from "./Financeiro";
import { formatarComFormato } from "./lib/format";

/**
 * Traduz o que a API financeira devolve para as props da tela nova.
 *
 * A tela (`Financeiro.tsx`) nasceu com dados de demonstração porque a ligação
 * com a API não existia. Ela existia: `/finances/overview`, `/health` e
 * `/payroll` já alimentavam a tela antiga. Este módulo é a ponte — e é função
 * pura, então dá para testar sem servidor.
 *
 * Regra: campo que a API não manda fica zerado, nunca inventado.
 */
export type DadosFinanceiro = {
  receita: number;
  despesa: number;
  meses: MesFinanceiro[];
  categorias: CategoriaDespesa[];
  lancamentos: Lancamento[];
  pessoas: PessoaCusto[];
};

type Trend = { month?: string; revenue?: number; expenses?: number };
type Transacao = { id?: string; description?: string; category?: string; type?: string; amount?: number; date?: string; status?: string };

export function montarFinanceiro(
  overview: FinanceOverview | null,
  saude: FinanceHealthStats | null,
  folha: FinanceTeamPayroll | null,
): DadosFinanceiro {
  const kpis = overview?.kpis;
  const receita = saude?.revenue ?? kpis?.mrr ?? 0;
  const despesa = saude?.expenses ?? kpis?.expenses ?? 0;

  const meses: MesFinanceiro[] = ((overview?.trend ?? []) as Trend[]).map((t) => ({
    rotulo: t.month ?? "—",
    receita: t.revenue ?? 0,
    despesa: t.expenses ?? 0,
  }));

  const categorias: CategoriaDespesa[] = (overview?.byCategory ?? []).map((c) => ({
    id: c.category,
    rotulo: c.category,
    valor: c.val,
  }));

  const lancamentos: Lancamento[] = ((overview?.transactions ?? []) as Transacao[]).map((t, i) => ({
    id: t.id ?? `tx-${i}`,
    // A API manda ISO ("2026-12-28"); a tabela do mockup escreve "28 dez".
    // Meio-dia local para a data do calendário não recuar de dia no fuso.
    data: t.date ? formatarComFormato(new Date(`${t.date.slice(0, 10)}T12:00:00`), { day: "numeric", month: "short" }).replace(".", "").replace(/ de /g, " ") : "—",
    descricao: t.description ?? "—",
    categoria: t.category ?? "—",
    tipo: t.type === "revenue" ? "entrada" : "saida",
    valor: t.amount ?? 0,
    // `status` é o campo novo da API: "paid" ou "pending". Sem ele, a coluna mostra "—".
    status: t.status === "paid" ? "paid" : t.status === "pending" ? "pending" : undefined,
  }));

  const pessoas: PessoaCusto[] = (folha?.members ?? []).map((m) => ({
    id: m.id,
    nome: m.name,
    cargo: m.role,
    score: m.performance ?? 0,
    salario: m.salary ?? 0,
    mercado: 0,
  }));

  return { receita, despesa, meses, categorias, lancamentos, pessoas };
}
