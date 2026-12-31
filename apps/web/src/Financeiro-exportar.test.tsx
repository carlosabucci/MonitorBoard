/**
 * O item "Exportar planilha" do Financeiro (#877).
 *
 * Ele existia no menu ⋯ com `onSelect: () => undefined`: abria, mostrava o
 * rótulo e não fazia nada. Agora gera o CSV do mês a partir dos lançamentos já
 * carregados, com o período no nome do arquivo — sem biblioteca de XLSX e sem
 * rota nova.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { definirFormatoDeData } from "./lib/format";

const exportarArquivo = vi.fn();

vi.mock("./csv", async () => {
  const real = await vi.importActual<typeof import("./csv")>("./csv");
  return { ...real, exportarArquivo };
});

const { Financeiro } = await import("./Financeiro");

const lancamentos = [
  { id: "l1", data: "28 dez", descricao: "Assinatura Render", categoria: "Infra", tipo: "saida" as const, valor: 1240 },
  { id: "l2", data: "27 dez", descricao: "Contrato mensal", categoria: "Receita", tipo: "entrada" as const, valor: 42000 },
];

describe("Financeiro — exportar planilha", () => {
  beforeEach(() => {
    exportarArquivo.mockReset();
    exportarArquivo.mockResolvedValue("financeiro-2026-12.csv");
  });

  it("gera o CSV do mês com o período no nome e o total na última linha", async () => {
    render(
      <ToastProvider>
        <Financeiro lancamentos={lancamentos} />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: texto("financeiro.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("financeiro.exportarXlsx") }));

    await waitFor(() => expect(exportarArquivo).toHaveBeenCalledTimes(1));

    const [tela, colunas, linhas, , nome] = exportarArquivo.mock.calls[0];
    expect(tela).toBe(texto("financeiro.titulo"));
    expect(nome).toMatch(/^financeiro-\d{4}-\d{2}\.csv$/);
    // Os dois lançamentos mais a linha de total.
    expect(linhas).toHaveLength(3);
    expect(linhas[2].descricao).toBe(texto("financeiro.totalDoMes"));
    expect(linhas[2].valor).toBe(42000 - 1240);
    expect(colunas.map((c: { titulo: string }) => c.titulo)).toContain(texto("financeiro.coluna.valor"));
  });
});

/**
 * A demo do Financeiro também segue o formato de data escolhido (#73).
 *
 * As datas da demonstração eram strings prontas ("28 dez") no módulo: a tela
 * real passava a mostrar ISO e a demo continuava em "28 dez", na mesma sessão.
 */
describe("Financeiro · formato de data na demonstração (#73)", () => {
  afterEach(() => {
    definirFormatoDeData("padrao");
  });

  const renderTela = () => render(<ToastProvider><Financeiro /></ToastProvider>);

  it("no padrão, a data da demo é a do print", () => {
    renderTela();
    expect(screen.getAllByText("28 dez").length).toBeGreaterThan(0);
  });

  it("com ISO escolhido, a mesma data da demo vira mês-dia", () => {
    definirFormatoDeData("iso");
    renderTela();
    expect(screen.getAllByText("12-28").length).toBeGreaterThan(0);
    expect(screen.queryByText("28 dez")).toBeNull();
  });
});
