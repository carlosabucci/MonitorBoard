/**
 * O contrato do `reportsApi` (#790).
 *
 * Oito métodos que nenhum teste tocava, e são todos de leitura com parâmetro
 * opcional: `period` em dois deles e `months` num terceiro. Errar a query
 * string não quebra build, devolve o relatório do período errado — que é o tipo
 * de erro que ninguém vê na tela, porque o número está lá e parece certo.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn();

vi.mock("./platform/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("./platform/http")>();
  return {
    ...real,
    request: (...args: unknown[]) => request(...args),
  };
});

const { reportsApi } = await import("./api");

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({});
});

describe("reportsApi — período opcional", () => {
  it("sem período, o relatório completo não leva query string", async () => {
    await reportsApi.getFull();

    expect(request.mock.calls[0][0]).toBe("GET");
    expect(request.mock.calls[0][1]).toBe("/reports");
  });

  it("com período, os dois relatórios que aceitam levam a query", async () => {
    await reportsApi.getFull("quarter");
    await reportsApi.getOverview("month");

    expect(request.mock.calls[0][1]).toBe("/reports?period=quarter");
    expect(request.mock.calls[1][1]).toBe("/reports/overview?period=month");
  });

  it("sem período, a visão geral também não leva", async () => {
    await reportsApi.getOverview();

    expect(request.mock.calls[0][1]).toBe("/reports/overview");
  });

  it("o financeiro pede seis meses por padrão e respeita o pedido", async () => {
    await reportsApi.getFinancial();
    await reportsApi.getFinancial(12);

    expect(request.mock.calls[0][1]).toBe("/reports/financial?months=6");
    expect(request.mock.calls[1][1]).toBe("/reports/financial?months=12");
  });
});

describe("reportsApi — as outras rotas", () => {
  it("cada uma pede o seu caminho, todas com GET", async () => {
    await reportsApi.getTeam();
    await reportsApi.getExpenses();
    await reportsApi.getActivity();
    await reportsApi.getNps();
    await reportsApi.getOperations();

    const caminhos = request.mock.calls.map((chamada) => chamada[1]);
    expect(caminhos).toEqual([
      "/reports/team",
      "/reports/expenses",
      "/reports/activity",
      "/reports/nps",
      "/reports/operations",
    ]);
    for (const chamada of request.mock.calls) expect(chamada[0]).toBe("GET");
  });
});
