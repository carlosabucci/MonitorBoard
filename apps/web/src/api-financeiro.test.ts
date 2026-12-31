/**
 * Finanças (#41, #1094).
 *
 * As três leituras e as duas escritas de transação. O que erra calado aqui é a
 * query string: `page`, `limit`, `type` e `search` só entram quando existem, e
 * um `page=undefined` na URL vira 400 ou, pior, uma lista sem filtro que a tela
 * mostra como se fosse o recorte pedido.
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

const { financeApi } = await import("./api");

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({});
});

describe("financeApi › leituras", () => {
  it("lê visão geral, saúde e folha nas rotas certas", async () => {
    await financeApi.getOverview();
    await financeApi.getHealth();
    await financeApi.getTeamPayroll();

    expect(request.mock.calls.map((c) => [c[0], c[1]])).toEqual([
      ["GET", "/finances/overview"],
      ["GET", "/finances/health"],
      ["GET", "/finances/payroll"],
    ]);
  });
});

describe("financeApi › transações", () => {
  it("sem parâmetro, a rota vai limpa", async () => {
    await financeApi.getTransactions();

    expect(request).toHaveBeenCalledWith("GET", "/finances/transactions");
  });

  it("monta a query só com o que veio", async () => {
    await financeApi.getTransactions({ page: 2, limit: 20 });

    expect(request).toHaveBeenCalledWith("GET", "/finances/transactions?page=2&limit=20");
  });

  it("leva tipo e busca quando existem", async () => {
    await financeApi.getTransactions({ type: "expense", search: "aluguel" });

    const url = request.mock.calls[0]![1] as string;
    expect(url).toContain("type=expense");
    expect(url).toContain("search=aluguel");
    // `page` e `limit` não vieram: não podem aparecer como "undefined".
    expect(url).not.toContain("page=");
    expect(url).not.toContain("limit=");
  });

  it("busca com espaço e acento vai codificada", async () => {
    await financeApi.getTransactions({ search: "luz elétrica" });

    const url = request.mock.calls[0]![1] as string;
    expect(url).not.toContain(" ");
    expect(url).toContain("search=luz+el%C3%A9trica");
  });

  it("page 0 é um valor, não ausência", async () => {
    await financeApi.getTransactions({ page: 0 });

    // `0` é falsy: um `if (params.page)` deixaria a página zero de fora.
    expect(request.mock.calls[0]![1]).toBe("/finances/transactions?page=0");
  });

  it("cria a transação com o corpo como veio", async () => {
    const corpo = { type: "revenue" as const, category: "vendas", description: "Contrato", amount: 1200 };

    await financeApi.createTransaction(corpo);

    expect(request).toHaveBeenCalledWith("POST", "/finances/transactions", corpo);
  });

  it("apaga a transação pela rota dela", async () => {
    await financeApi.deleteTransaction("t-9");

    expect(request).toHaveBeenCalledWith("DELETE", "/finances/transactions/t-9");
  });
});
