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
import { LANCAMENTOS_DEMO } from "./financeiro-demo";
import { texto } from "@monitorboard/i18n";
import { useState } from "react";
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

  it("o valor sai em centavos, sem sobra de float", async () => {
    // 0,10 + 0,20 em float dá 0,30000000000000004, e isso ia inteiro para o CSV.
    const centavos = [
      { id: "c1", data: "2026-12-28", descricao: "Café", categoria: "Outros", tipo: "entrada" as const, valor: 0.1 },
      { id: "c2", data: "2026-12-27", descricao: "Pão", categoria: "Outros", tipo: "entrada" as const, valor: 0.2 },
    ];
    render(
      <ToastProvider>
        <Financeiro lancamentos={centavos} />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: texto("financeiro.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("financeiro.exportarXlsx") }));
    await waitFor(() => expect(exportarArquivo).toHaveBeenCalledTimes(1));

    const [, , linhas] = exportarArquivo.mock.calls[0];
    expect(linhas[2].valor).toBe(0.3);
  });

  it("a coluna Data da planilha sai com a data de cada lançamento, não com traço", async () => {
    // A API manda ISO e a linha do arquivo já nasce com a data escrita. Formatar
    // de novo na coluna lia "28 dez" como se fosse ISO, dava data inválida e a
    // planilha do mês saía com "—" em todas as linhas.
    const emIso = [
      { id: "i1", data: "2026-12-28", descricao: "Assinatura Render", categoria: "Infra", tipo: "saida" as const, valor: 1240 },
    ];
    render(
      <ToastProvider>
        <Financeiro lancamentos={emIso} />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: texto("financeiro.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("financeiro.exportarXlsx") }));
    await waitFor(() => expect(exportarArquivo).toHaveBeenCalledTimes(1));

    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    const colunaData = (colunas as { titulo: string; valor: (l: { data: string }) => string }[]).find(
      (c) => c.titulo === texto("financeiro.coluna.data"),
    );
    // O lançamento sai com a data no formato escolhido; a linha de total não tem data.
    expect((linhas as { data: string }[]).map((l) => colunaData?.valor(l))).toEqual(["28 dez", ""]);
  });
});

/**
 * Trocar o formato de data muda a coluna Data na hora (#73).
 *
 * O módulo que monta os lançamentos formatava a data antes de entregar a lista:
 * a coluna ficava com o texto do momento da montagem, e a troca de preferência
 * só aparecia depois de recarregar. Quem formata é a célula.
 */
describe("Financeiro · formato de data sem recarregar (#73)", () => {
  afterEach(() => {
    definirFormatoDeData("padrao");
  });

  function TelaComPreferencia() {
    const [, setVersao] = useState(0);
    return (
      <>
        <button
          type="button"
          onClick={() => {
            definirFormatoDeData("iso");
            setVersao((n) => n + 1);
          }}
        >
          trocar formato
        </button>
        <Financeiro lancamentos={LANCAMENTOS_DEMO} />
      </>
    );
  }

  it("no padrão, a coluna escreve a data como o print", () => {
    render(<ToastProvider><Financeiro lancamentos={LANCAMENTOS_DEMO} /></ToastProvider>);
    expect(screen.getAllByText("28 dez").length).toBeGreaterThan(0);
  });

  it("trocando o formato sem recarregar, a coluna acompanha", async () => {
    render(
      <ToastProvider>
        <TelaComPreferencia />
      </ToastProvider>,
    );
    expect(screen.getAllByText("28 dez").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "trocar formato" }));

    expect(screen.getAllByText("12-28").length).toBeGreaterThan(0);
    expect(screen.queryByText("28 dez")).toBeNull();
  });
});
