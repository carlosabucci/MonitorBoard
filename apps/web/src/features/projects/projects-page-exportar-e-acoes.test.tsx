/**
 * O CSV de Projetos, os dois menus de filtro e a exclusão.
 *
 * A suíte da tela prende o quadro, a lista e o destaque. Ficavam de fora o
 * caminho que monta o arquivo (seis colunas, com o recorte de escopo e status
 * aplicado), os menus de escopo e de status, e a exclusão pelo menu da linha.
 * O hook de exportar é falso no teste, então as funções de valor das colunas
 * precisam ser chamadas à mão — é nelas que o progresso ganha o "%" e a
 * contagem de tarefas vira "3/10".
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { ProjectsPage, type ProjetoItem } from "./projects-page";

const exportar = vi.hoisted(() => vi.fn());
vi.mock("../../use-exportar", () => ({ useExportarCsv: () => exportar }));

const projetos: ProjetoItem[] = [
  { id: "p1", nome: "Aurora", cliente: "Interno", progresso: 40, status: "emDia", prazo: "28 dez 2026", equipe: ["AR"], dono: "Ana Ribeiro", tarefas: { feitas: 3, total: 10 } },
  { id: "p2", nome: "Cais", cliente: "Interno", progresso: 70, status: "emRisco", prazo: "30 dez 2026", equipe: ["RN"], dono: "Rafael Nunes" },
];

const renderizar = (props: Parameters<typeof ProjectsPage>[0]) =>
  render(
    <ToastProvider>
      <ProjectsPage {...props} />
    </ToastProvider>,
  );

async function itemDoMenu(nomeMenu: string, item: string) {
  await userEvent.click(screen.getByRole("button", { name: nomeMenu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

async function itemDeMenuComSelecao(nomeMenu: string, item: string) {
  await userEvent.click(screen.getByRole("button", { name: nomeMenu }));
  await userEvent.click(await screen.findByRole("menuitemradio", { name: item }));
}

describe("ProjectsPage › exportar", () => {
  it("leva as seis colunas e o recorte da tela", async () => {
    renderizar({ projetos });

    await itemDoMenu(texto("projetos.acoes"), texto("projetos.exportarCsv"));

    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1));
    const [tela, colunas, linhas] = exportar.mock.calls[0] as [
      string,
      { titulo: string; valor: (p: ProjetoItem) => string }[],
      ProjetoItem[],
    ];

    expect(tela).toBe(texto("projetos.titulo"));
    expect(colunas.map((c) => c.titulo)).toEqual([
      texto("projetos.coluna.projeto"),
      texto("projetos.coluna.dono"),
      texto("projetos.coluna.progresso"),
      texto("projetos.coluna.tarefas"),
      texto("projetos.coluna.prazo"),
      texto("projetos.coluna.status"),
    ]);
    expect(linhas.map((p) => p.id)).toEqual(["p1", "p2"]);

    // O texto do estado no arquivo vem de `statusProjeto.*`, não de
    // `projetos.status.*` — são chaves diferentes para a mesma ideia.
    const estados: Record<string, ChaveSemVariaveis> = {
      aFazer: "statusProjeto.aFazer",
      emAndamento: "statusProjeto.emAndamento",
      emRevisao: "statusProjeto.emRevisao",
      emDia: "statusProjeto.emDia",
      emRisco: "statusProjeto.emRisco",
      atrasado: "statusProjeto.atrasado",
      pausado: "statusProjeto.pausado",
      concluido: "statusProjeto.concluido",
      cancelado: "statusProjeto.cancelado",
    };
    const comTarefas = linhas[0]!;
    const semTarefas = linhas[1]!;
    expect(colunas.map((c) => c.valor(comTarefas))).toEqual([
      "Aurora",
      "Ana Ribeiro",
      "40%",
      "3/10",
      "28 dez 2026",
      texto(estados[comTarefas.status]!),
    ]);
    // Sem contagem de tarefas, a coluna sai vazia — e não "undefined/undefined".
    expect(colunas[3]!.valor(semTarefas)).toBe("");
  });

  it("o escopo do dono e o filtro de status valem para o arquivo também", async () => {
    renderizar({ projetos });

    await itemDeMenuComSelecao(texto("projetos.escopo.empresa"), "Rafael Nunes");
    await itemDoMenu(texto("projetos.acoes"), texto("projetos.exportarCsv"));

    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1));
    expect((exportar.mock.calls[0]![2] as ProjetoItem[]).map((p) => p.id)).toEqual(["p2"]);
  });
});

describe("ProjectsPage › filtros", () => {
  it("filtrar por status deixa só os projetos naquele estado", async () => {
    renderizar({ projetos });
    await userEvent.click(screen.getByRole("tab", { name: texto("projetos.visao.lista") }));

    // "Status" é o nome da pílula e também o do cabeçalho ordenável da tabela:
    // a pílula é a primeira, porque vem antes da tabela no documento.
    await userEvent.click(screen.getAllByRole("button", { name: texto("projetos.filtro.status") })[0]!);
    await userEvent.click(await screen.findByRole("menuitemradio", { name: texto("projetos.filtro.emRisco") }));

    const tabela = screen.getByRole("table");
    expect(within(tabela).getByText("Cais")).toBeInTheDocument();
    expect(within(tabela).queryByText("Aurora")).toBeNull();
  });
});

describe("ProjectsPage › excluir", () => {
  it("o menu da linha pede confirmação e só então exclui", async () => {
    const excluir = vi.fn().mockResolvedValue(undefined);
    renderizar({ projetos, aoExcluir: excluir });
    await userEvent.click(screen.getByRole("tab", { name: texto("projetos.visao.lista") }));

    await userEvent.click(screen.getByRole("button", { name: "Ações do projeto Aurora" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Excluir projeto" }));

    const modal = within(await screen.findByRole("dialog"));
    expect(modal.getByText(/Aurora/)).toBeInTheDocument();
    expect(excluir).not.toHaveBeenCalled();

    await userEvent.click(modal.getByRole("button", { name: texto("comum.excluir") }));

    await waitFor(() => expect(excluir).toHaveBeenCalledTimes(1));
    expect(excluir.mock.calls[0]![0].id).toBe("p1");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("cancelar a exclusão fecha o aviso sem excluir", async () => {
    const excluir = vi.fn();
    renderizar({ projetos, aoExcluir: excluir });
    await userEvent.click(screen.getByRole("tab", { name: texto("projetos.visao.lista") }));

    await userEvent.click(screen.getByRole("button", { name: "Ações do projeto Cais" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Excluir projeto" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: texto("comum.cancelar") }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(excluir).not.toHaveBeenCalled();
  });
});

describe("ProjectsPage › ação primária", () => {
  it("Novo projeto chama quem abre o formulário", async () => {
    const criar = vi.fn();
    renderizar({ projetos, aoCriar: criar });

    await userEvent.click(screen.getByRole("button", { name: texto("projetos.novo") }));

    expect(criar).toHaveBeenCalledTimes(1);
  });
});
