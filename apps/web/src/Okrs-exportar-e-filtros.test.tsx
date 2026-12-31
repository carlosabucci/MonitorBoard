/**
 * O menu de ações e os dois filtros da tela de OKR.
 *
 * As suítes vizinhas prendem os recortes (escopo, trimestre, média, check-in) e
 * o estado de falha. Ficava de fora o que só acontece com o menu aberto: o CSV
 * do que está na tela, com as cinco colunas e o recorte aplicado, o item
 * "Histórico", e o filtro de trimestre escolhido no menu — inclusive um
 * trimestre fora do formato `Qn AAAA`, que a tela mostra como veio.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { Okrs, type ObjetivoOkr } from "./Okrs";

const exportar = vi.hoisted(() => vi.fn());
vi.mock("./use-exportar", () => ({ useExportarCsv: () => exportar }));

function objetivo(over: Partial<ObjetivoOkr> & { id: string }): ObjetivoOkr {
  return {
    titulo: `Objetivo ${over.id}`,
    descricao: "descrição do objetivo",
    dono: "Ana Ribeiro",
    trimestre: "Q4 2026",
    progresso: 50,
    estado: "andamento",
    escopo: "company",
    resultados: [],
    ...over,
  };
}

const objetivos: ObjetivoOkr[] = [
  objetivo({ id: "a", titulo: "Reduzir o tempo de ciclo", progresso: 40 }),
  objetivo({ id: "b", titulo: "Aumentar a retenção", trimestre: "Q3 2026", progresso: 80, estado: "risco" }),
];

const renderizar = (props: Parameters<typeof Okrs>[0]) =>
  render(
    <ToastProvider>
      <Okrs {...props} />
    </ToastProvider>,
  );

async function itemDoMenuDoTopo(nomeMenu: string, item: string) {
  await userEvent.click(screen.getByRole("button", { name: nomeMenu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

describe("Okrs › exportar", () => {
  it("leva as cinco colunas e só os objetivos que estão na tela", async () => {
    renderizar({ objetivos, trimestreAtual: "Q4 2026" });

    // O trimestre corrente já recorta a lista: o arquivo tem de sair igual.
    await itemDoMenuDoTopo(texto("okrs.acoes"), texto("okrs.exportar"));

    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1));
    const [tela, colunas, linhas] = exportar.mock.calls[0] as [string, { titulo: string; valor: (o: ObjetivoOkr) => string }[], ObjetivoOkr[]];

    expect(tela).toBe(texto("okrs.titulo"));
    expect(colunas.map((c) => c.titulo)).toEqual([
      texto("okrs.coluna.objetivo"),
      texto("okrs.coluna.dono"),
      texto("okrs.coluna.trimestre"),
      texto("okrs.coluna.progresso"),
      texto("okrs.coluna.estado"),
    ]);
    expect(linhas.map((o) => o.id)).toEqual(["a"]);

    // O hook é falso, então as funções de valor só rodam se o teste as chamar.
    // É nelas que o estado vira palavra e o progresso ganha o "%".
    const estados: Record<string, ChaveSemVariaveis> = {
      andamento: "okrs.estado.andamento",
      risco: "okrs.estado.risco",
      concluido: "okrs.estado.concluido",
    };
    const alvo = linhas[0]!;
    expect(colunas.map((c) => c.valor(alvo))).toEqual([
      "Reduzir o tempo de ciclo",
      "Ana Ribeiro",
      "Q4 2026",
      "40%",
      texto(estados[alvo.estado]!),
    ]);
  });
});

describe("Okrs › filtro de trimestre no menu", () => {
  it("escolher outro trimestre troca a lista e o rótulo da pílula", async () => {
    renderizar({ objetivos });

    // A pílula do trimestre mostra o valor escolhido, não o rótulo do menu.
    // O item do menu traz o intervalo de meses junto: "Q3 2026 · jul – set".
    await userEvent.click(screen.getByRole("button", { name: texto("okrs.filtro.todos") }));
    // Item com marcação de selecionado é `menuitemradio`, não `menuitem`.
    await userEvent.click(await screen.findByRole("menuitemradio", { name: /^Q3 2026/ }));

    // O título aparece duas vezes (cartão e coluna da direita): conta, não pega um.
    expect(screen.getAllByText("Aumentar a retenção").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Reduzir o tempo de ciclo")).toHaveLength(0);
    expect(screen.getByRole("button", { name: /Q3 2026/ })).toBeInTheDocument();
  });

  it("trimestre fora do formato Qn AAAA aparece como veio", async () => {
    renderizar({ objetivos: [objetivo({ id: "c", titulo: "Meta anual", trimestre: "2026" })] });

    await userEvent.click(screen.getByRole("button", { name: texto("okrs.filtro.todos") }));
    // Sem o formato esperado não há intervalo de meses para inventar.
    expect(await screen.findByRole("menuitemradio", { name: /^2026/ })).toBeInTheDocument();
  });
});

describe("Okrs › menu do cabeçalho", () => {
  it("histórico não derruba a tela", async () => {
    renderizar({ objetivos });

    await itemDoMenuDoTopo(texto("okrs.acoes"), texto("okrs.historico"));

    // O título aparece no cartão e na coluna da direita: basta não ter quebrado.
    expect(screen.getAllByText("Reduzir o tempo de ciclo").length).toBeGreaterThan(0);
  });
});
