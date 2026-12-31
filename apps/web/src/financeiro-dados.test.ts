/**
 * A tela financeira nova vivia de fixture. Este módulo é a ponte com a API que
 * já existia; aqui garantimos que ele não inventa número e que não perde campo.
 */
import { afterEach, describe, expect, it } from "vitest";
import { montarFinanceiro } from "./financeiro-dados";
import { definirFormatoDeData } from "./lib/format";
import type { FinanceHealthStats, FinanceOverview, FinanceTeamPayroll } from "./api";

const overview = {
  kpis: { mrr: 1000, arr: 12000, expenses: 400, profit: 600, profitMargin: 60 },
  trend: [
    { month: "nov/26", revenue: 900, expenses: 350, profit: 550, margin: 61 },
    { month: "dez/26", revenue: 1000, expenses: 400, profit: 600, margin: 60 },
  ],
  transactions: [
    { id: "tx1", description: "Mensalidade Aurora", amount: 1000, type: "revenue", category: "Contratos", date: "28/12/2026" },
    { id: "tx2", description: "AWS", amount: 400, type: "expense", category: "Infra", date: "27/12/2026" },
  ],
  byCategory: [{ category: "Infra", val: 400, pct: 100 }],
} as unknown as FinanceOverview;

const saude = { revenue: 1000, expenses: 400, profit: 600, margin: 60, costPerEmployee: 50, headcount: 8, healthScore: 80, runway: 9 } as FinanceHealthStats;

const folha = {
  members: [{ id: "u1", name: "Marina", initials: "MP", role: "Designer", salary: 9000, performance: 92, totalCost: 12000 }],
  summary: { totalPayroll: 12000, avgSalary: 9000, avgPerformance: 92, payrollPctRevenue: 30, headcount: 1 },
} as unknown as FinanceTeamPayroll;

describe("montarFinanceiro", () => {
  it("usa receita e despesa da saúde quando ela responde", () => {
    const d = montarFinanceiro(overview, saude, folha);
    expect(d.receita).toBe(1000);
    expect(d.despesa).toBe(400);
  });

  it("cai nos KPIs do overview quando a saúde não vem", () => {
    const d = montarFinanceiro(overview, null, null);
    expect(d.receita).toBe(1000);
    expect(d.despesa).toBe(400);
  });

  it("mapeia tendência, categorias e lançamentos", () => {
    const d = montarFinanceiro(overview, saude, folha);
    expect(d.meses).toEqual([
      { rotulo: "nov/26", receita: 900, despesa: 350 },
      { rotulo: "dez/26", receita: 1000, despesa: 400 },
    ]);
    expect(d.categorias).toEqual([{ id: "Infra", rotulo: "Infra", valor: 400 }]);
    expect(d.lancamentos[0]).toMatchObject({ id: "tx1", tipo: "entrada", valor: 1000, categoria: "Contratos" });
    expect(d.lancamentos[1]).toMatchObject({ id: "tx2", tipo: "saida", valor: 400 });
  });

  it("mapeia a folha para a lista de custo por pessoa", () => {
    const d = montarFinanceiro(overview, saude, folha);
    expect(d.pessoas[0]).toMatchObject({ id: "u1", nome: "Marina", cargo: "Designer", score: 92, salario: 9000 });
  });

  it("sem dado nenhum devolve zero, nunca número inventado", () => {
    const d = montarFinanceiro(null, null, null);
    expect(d).toEqual({ receita: 0, despesa: 0, meses: [], categorias: [], lancamentos: [], pessoas: [] });
  });
});

/**
 * A data do lançamento segue o formato escolhido em Configurações (#73).
 *
 * Antes, o módulo formatava com opções cravadas: quem escolhia ISO via ISO em
 * Projetos e continuava vendo "28 dez" aqui, na mesma sessão.
 */
describe("financeiro-dados · formato de data", () => {
  afterEach(() => {
    definirFormatoDeData("padrao");
  });

  /** A API manda ISO; o fixture antigo usava dd/mm/aaaa e caía em "—" de propósito. */
  const comIso = {
    ...overview,
    transactions: [
      { id: "tx1", description: "Mensalidade Aurora", amount: 1000, type: "revenue", category: "Contratos", date: "2026-12-28" },
    ],
  } as unknown as FinanceOverview;

  it("no padrão, a data continua como o print de hoje", () => {
    const d = montarFinanceiro(comIso, saude, folha);
    expect(d.lancamentos[0].data).toBe("28 dez");
  });

  it("com ISO escolhido, a mesma data sai em mês-dia", () => {
    definirFormatoDeData("iso");
    const d = montarFinanceiro(comIso, saude, folha);
    expect(d.lancamentos[0].data).toBe("12-28");
  });
});
