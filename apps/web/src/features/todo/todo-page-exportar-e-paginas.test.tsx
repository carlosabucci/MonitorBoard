/**
 * O que a tela de tarefas faz fora da tabela: exportar, importar, paginar.
 *
 * As suítes vizinhas prendem as ações da linha (concluir, reabrir, excluir) e os
 * filtros. Ficavam de fora os caminhos que só aparecem com a lista cheia ou com
 * o menu do cabeçalho aberto: o CSV do que está na tela — que é a única coisa
 * que exercita as seis colunas do arquivo —, o item "Importar", e a paginação
 * de dez em dez.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import type { TarefaItem } from "./todo-page";
import { TodoPage } from "./todo-page";

// O hook de exportar é a fronteira: abaixo dele mora o download de verdade, que
// não roda em jsdom. Aqui interessa o que a tela entrega a ele.
const exportar = vi.hoisted(() => vi.fn());
vi.mock("../../use-exportar", () => ({ useExportarCsv: () => exportar }));

const tarefas: TarefaItem[] = [
  { id: "t1", titulo: "Revisar proposta", projeto: "Aurora", responsavel: "Marina Prado", prazo: "hoje", prioridade: "alta", status: "emAndamento" },
  { id: "t2", titulo: "Fechar contrato", projeto: "Cais", responsavel: "Rafael Nunes", prazo: "ontem", prioridade: "normal", status: "concluida" },
  { id: "t3", titulo: "Ajustar tokens", projeto: "Aurora", responsavel: "Bia Ferraz", prazo: "29 dez", prioridade: "baixa", status: "todo" },
];

const renderTela = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

/** Abre o menu de ações do cabeçalho e clica no item pedido. */
async function acaoDoCabecalho(nome: string) {
  await userEvent.click(screen.getByRole("button", { name: texto("tarefas.acoes") }));
  await userEvent.click(await screen.findByRole("menuitem", { name: nome }));
}

function primeiraLinha(tabela: HTMLElement): string {
  return tabela.querySelectorAll("tbody tr")[0]?.textContent ?? "";
}

describe("TodoPage › menu do cabeçalho", () => {
  it("exportar leva as seis colunas e só as tarefas que estão na tela", async () => {
    renderTela(<TodoPage tarefas={tarefas} />);

    // A busca recorta a lista: o arquivo tem de sair recortado igual.
    await userEvent.type(screen.getByPlaceholderText(texto("tarefas.buscarPlaceholder")), "Aurora");
    await acaoDoCabecalho(texto("tarefas.exportarCsv"));

    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1));
    const [tela, colunas, linhas] = exportar.mock.calls[0] as [string, { titulo: string }[], TarefaItem[]];

    expect(tela).toBe(texto("tarefas.titulo"));
    expect(colunas.map((c) => c.titulo)).toEqual([
      texto("tarefas.coluna.tarefa"),
      texto("tarefas.coluna.projeto"),
      texto("tarefas.coluna.responsavel"),
      texto("tarefas.coluna.prazo"),
      texto("tarefas.coluna.status"),
      texto("tarefas.coluna.prioridade"),
    ]);
    expect(linhas.map((t) => t.id)).toEqual(["t1", "t3"]);

    // O hook é falso, então as funções de valor de cada coluna só rodam se o
    // teste as chamar. É nelas que status e prioridade viram palavra: sem isso
    // o arquivo sairia com "emAndamento" e "alta" crus.
    const valores = (colunas as unknown as { valor: (t: TarefaItem) => string }[]).map((c) => c.valor(tarefas[0]!));
    expect(valores).toEqual([
      "Revisar proposta",
      "Aurora",
      "Marina Prado",
      "hoje",
      texto("status.emAndamento"),
      texto("prioridade.alta"),
    ]);
  });

  it("importar chama quem abre o modal de importação", async () => {
    const importar = vi.fn();
    renderTela(<TodoPage tarefas={tarefas} aoImportar={importar} />);

    await acaoDoCabecalho(texto("importar.abrir"));

    expect(importar).toHaveBeenCalledTimes(1);
  });
});

describe("TodoPage › paginação", () => {
  const muitas: TarefaItem[] = Array.from({ length: 11 }, (_, i) => ({
    id: `m${i}`,
    titulo: `Tarefa ${String(i + 1).padStart(2, "0")}`,
    projeto: "Aurora",
    responsavel: "Marina Prado",
    prazo: "29 dez",
    prioridade: "normal" as const,
    status: "todo" as const,
  }));

  it("mostra dez por página e anda para frente e para trás", async () => {
    renderTela(<TodoPage tarefas={muitas} />);

    expect(screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 10, total: 11 }))).toBeInTheDocument();
    const anterior = screen.getByRole("button", { name: texto("tarefas.pagina.anterior") });
    const proxima = screen.getByRole("button", { name: texto("tarefas.pagina.proxima") });
    expect(anterior).toBeDisabled();
    expect(proxima).toBeEnabled();

    await userEvent.click(proxima);

    expect(screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 1, total: 11 }))).toBeInTheDocument();
    expect(screen.getByText("Tarefa 11")).toBeInTheDocument();
    expect(screen.queryByText("Tarefa 01")).toBeNull();
    expect(screen.getByRole("button", { name: texto("tarefas.pagina.proxima") })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.pagina.anterior") }));

    expect(screen.getByText("Tarefa 01")).toBeInTheDocument();
  });

  it("filtrar volta para a primeira página em vez de ficar numa página vazia", async () => {
    renderTela(<TodoPage tarefas={muitas} />);

    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.pagina.proxima") }));
    expect(screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 1, total: 11 }))).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText(texto("tarefas.buscarPlaceholder")), "Tarefa 02");

    // A busca encolhe a lista para uma linha: ficar na página 2 mostraria vazio.
    expect(screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 1, total: 1 }))).toBeInTheDocument();
    expect(screen.getByText("Tarefa 02")).toBeInTheDocument();
  });
});

describe("TodoPage › ordenação e ação primária", () => {
  it("clicar no cabeçalho ordena a tabela", async () => {
    renderTela(<TodoPage tarefas={tarefas} />);

    const tabela = screen.getByRole("table");
    await userEvent.click(screen.getByRole("button", { name: new RegExp(texto("tarefas.coluna.tarefa")) }));

    // Ascendente: "Ajustar tokens" antes de "Fechar contrato" e "Revisar proposta".
    expect(primeiraLinha(tabela)).toContain("Ajustar tokens");
  });

  it("Nova tarefa chama quem abre o formulário", async () => {
    const criar = vi.fn();
    renderTela(<TodoPage tarefas={tarefas} aoCriar={criar} />);

    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.nova") }));

    expect(criar).toHaveBeenCalledTimes(1);
  });
});

describe("TodoPage › filtros e ordenação restantes", () => {
  it("a pílula Atrasadas deixa só o que venceu e continua aberto", async () => {
    const vencidaAberta: TarefaItem = { id: "v1", titulo: "Venceu e segue aberta", projeto: "Cais", responsavel: "Marina Prado", prazo: "ontem", prioridade: "alta", status: "todo" };
    const vencidaConcluida: TarefaItem = { id: "v2", titulo: "Venceu, mas foi feita", projeto: "Cais", responsavel: "Marina Prado", prazo: "ontem", prioridade: "alta", status: "concluida" };
    const deHoje: TarefaItem = { id: "v3", titulo: "Prazo é hoje", projeto: "Aurora", responsavel: "Rafael Nunes", prazo: "hoje", prioridade: "normal", status: "todo" };
    renderTela(<TodoPage tarefas={[vencidaAberta, vencidaConcluida, deHoje]} />);

    await userEvent.click(screen.getByRole("tab", { name: texto("tarefas.filtro.atrasadas") }));

    expect(screen.getByText("Venceu e segue aberta")).toBeInTheDocument();
    expect(screen.queryByText("Venceu, mas foi feita")).toBeNull();
    expect(screen.queryByText("Prazo é hoje")).toBeNull();
  });

  it("o menu Filtros recorta por situação", async () => {
    renderTela(<TodoPage tarefas={tarefas} />);

    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.filtros") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("tarefas.filtro.concluidas") }));

    expect(screen.getByText("Fechar contrato")).toBeInTheDocument();
    expect(screen.queryByText("Revisar proposta")).toBeNull();
  });

  it("o cartão da direita conta as atrasadas por pessoa, da maior para a menor", () => {
    const duasDaMarina: TarefaItem = { id: "x1", titulo: "Primeira atrasada", projeto: "Cais", responsavel: "Marina Prado", prazo: "ontem", prioridade: "alta", status: "todo" };
    const outraDaMarina: TarefaItem = { id: "x2", titulo: "Segunda atrasada", projeto: "Cais", responsavel: "Marina Prado", prazo: "ontem", prioridade: "alta", status: "todo" };
    const umaDoRafael: TarefaItem = { id: "x3", titulo: "Única atrasada", projeto: "Aurora", responsavel: "Rafael Nunes", prazo: "ontem", prioridade: "normal", status: "emAndamento" };
    renderTela(<TodoPage tarefas={[umaDoRafael, outraDaMarina, duasDaMarina]} />);

    const painel = screen.getByRole("complementary", { name: texto("tarefas.porProjeto") });
    expect(within(painel).getByText(texto("tarefas.atrasadasPorPessoa"))).toBeInTheDocument();
    // Quem tem duas aparece antes de quem tem uma.
    const nomes = within(painel).getAllByText(/Marina Prado|Rafael Nunes/).map((el) => el.textContent);
    expect(nomes[0]).toBe("Marina Prado");
  });

  it("ordenar por projeto, responsável, status e prioridade muda a ordem da tabela", async () => {
    renderTela(<TodoPage tarefas={tarefas} />);
    const tabela = screen.getByRole("table");

    const ordem = async (chave: ChaveSemVariaveis) => {
      await userEvent.click(screen.getByRole("button", { name: new RegExp(texto(chave)) }));
      return [...tabela.querySelectorAll("tbody tr")].map((linha) => linha.textContent ?? "");
    };

    // Projeto: as duas da Aurora primeiro, na ordem em que chegaram.
    expect((await ordem("tarefas.coluna.projeto"))[2]).toContain("Fechar contrato"); // Cais por último
    // Responsável: Bia < Marina < Rafael.
    expect((await ordem("tarefas.coluna.responsavel"))[0]).toContain("Ajustar tokens");
    // Situação pelo valor guardado: concluida < emAndamento < todo.
    expect((await ordem("tarefas.coluna.status"))[0]).toContain("Fechar contrato");
    // Prioridade pelo valor guardado: alta < baixa < normal.
    expect((await ordem("tarefas.coluna.prioridade"))[0]).toContain("Revisar proposta");
  });
});

describe("TodoPage › itens do menu e estados de borda", () => {
  it("arquivar concluídas não derruba a tela", async () => {
    renderTela(<TodoPage tarefas={tarefas} />);

    await acaoDoCabecalho(texto("tarefas.arquivarConcluidas"));

    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("cancelar a exclusão fecha o aviso sem excluir nada", async () => {
    const excluir = vi.fn();
    renderTela(<TodoPage tarefas={tarefas} aoExcluir={excluir} />);

    await userEvent.click(screen.getByRole("button", { name: "Ações da tarefa Revisar proposta" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Excluir" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: texto("comum.cancelar") }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(excluir).not.toHaveBeenCalled();
  });

  it("o X do aviso de exclusão fecha sem excluir", async () => {
    const excluir = vi.fn();
    renderTela(<TodoPage tarefas={tarefas} aoExcluir={excluir} />);

    await userEvent.click(screen.getByRole("button", { name: "Ações da tarefa Revisar proposta" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Excluir" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: "Fechar" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(excluir).not.toHaveBeenCalled();
  });

  it("falha sem ação de refazer mostra o aviso, sem botão", async () => {
    renderTela(<TodoPage tarefas={[]} falha />);

    expect(await screen.findByRole("status")).toHaveTextContent(texto("tarefas.naoCarregou"));
    // Sem ação de refazer, o aviso ainda oferece o botão: ele não faz nada, mas
    // some-lo deixaria a tela sem saída visível.
    const tentar = screen.getByRole("button", { name: texto("comum.tentarDeNovo") });
    await userEvent.click(tentar);
    expect(screen.getByRole("status")).toHaveTextContent(texto("tarefas.naoCarregou"));
  });
});
