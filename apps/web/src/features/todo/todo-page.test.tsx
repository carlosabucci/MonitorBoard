/**
 * A tela de tarefas nasceu só de leitura: não dava para concluir, reabrir nem
 * excluir (#384). Estes testes prendem as três ações e a confirmação da
 * exclusão. As ações moram no menu ⋯ de cada linha, então abrir o menu faz parte
 * do caminho.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { describe, expect, it, vi } from "vitest";
import { TodoPage, type TarefaItem } from "./todo-page";

const tarefas: TarefaItem[] = [
  { id: "t1", titulo: "Revisar proposta", projeto: "Aurora", responsavel: "Marina", prazo: "hoje", prioridade: "alta", status: "emAndamento" },
  { id: "t2", titulo: "Fechar contrato", projeto: "Cais", responsavel: "Rafael", prazo: "ontem", prioridade: "normal", status: "concluida" },
];

/** Abre o menu ⋯ da linha e devolve o item pedido. */
async function acaoDaLinha(titulo: string, acao: "Concluir" | "Reabrir" | "Excluir") {
  await userEvent.click(screen.getByRole("button", { name: `Ações da tarefa ${titulo}` }));
  return screen.findByRole("menuitem", { name: acao });
}

/** As telas usam `useToast`, que precisa do provider do kit. */
const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe("TodoPage — ações", () => {
  it("concluir chama a ação com a tarefa certa", async () => {
    const concluir = vi.fn().mockResolvedValue(undefined);
    renderTela(<TodoPage tarefas={tarefas} aoConcluir={concluir} />);

    await userEvent.click(await acaoDaLinha("Revisar proposta", "Concluir"));

    await waitFor(() => expect(concluir).toHaveBeenCalledTimes(1));
    expect(concluir.mock.calls[0][0].id).toBe("t1");
  });

  it("tarefa concluída mostra Reabrir, não Concluir", async () => {
    const reabrir = vi.fn().mockResolvedValue(undefined);
    renderTela(<TodoPage tarefas={tarefas} aoReabrir={reabrir} />);

    expect(screen.queryByRole("button", { name: /Ações da tarefa Revisar proposta/ })).toBeInTheDocument();
    await userEvent.click(await acaoDaLinha("Fechar contrato", "Reabrir"));

    await waitFor(() => expect(reabrir).toHaveBeenCalledTimes(1));
    expect(reabrir.mock.calls[0][0].id).toBe("t2");
  });

  it("excluir pede confirmação antes de chamar", async () => {
    const excluir = vi.fn().mockResolvedValue(undefined);
    renderTela(<TodoPage tarefas={tarefas} aoExcluir={excluir} />);

    await userEvent.click(await acaoDaLinha("Revisar proposta", "Excluir"));
    expect(excluir).not.toHaveBeenCalled();

    const modal = within(await screen.findByRole("dialog"));
    expect(modal.getByText(/Revisar proposta/)).toBeInTheDocument();
    await userEvent.click(modal.getByRole("button", { name: "Excluir" }));

    await waitFor(() => expect(excluir).toHaveBeenCalledTimes(1));
    expect(excluir.mock.calls[0][0].id).toBe("t1");
  });

  it("erro de quem executa aparece na tela", async () => {
    const concluir = vi.fn().mockRejectedValue(new Error("Sem permissão"));
    renderTela(<TodoPage tarefas={tarefas} aoConcluir={concluir} />);

    await userEvent.click(await acaoDaLinha("Revisar proposta", "Concluir"));

    expect(await screen.findByRole("alert")).toHaveTextContent("Sem permissão");
  });

  it("sem as ações, a coluna de ações não aparece", () => {
    renderTela(<TodoPage tarefas={tarefas} />);
    expect(screen.queryByRole("button", { name: /Ações da tarefa/ })).not.toBeInTheDocument();
  });

  it("quando a busca falha e não há tarefa na tela, diz o que aconteceu e oferece refazer", async () => {
    const tentar = vi.fn();
    renderTela(<TodoPage tarefas={[]} falha aoTentarDeNovo={tentar} />);

    // O texto de "nenhuma tarefa" mentiria: o certo é "a API não respondeu".
    expect(screen.queryByText("Nenhuma tarefa por aqui")).not.toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent("Não foi possível carregar as tarefas.");

    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(tentar).toHaveBeenCalled();
  });
});

/**
 * Os filtros combinados (#41, fatia 2).
 *
 * Dois defeitos que só aparecem com dado de verdade: "Sem prazo" não mostrava
 * nada, porque a tela escreve "—" no lugar da data e o filtro exigia texto
 * vazio; e "Minhas" casava por pedaço do nome, então a Ana via tarefa da
 * Mariana.
 */
describe("TodoPage — filtros", () => {
  const comPrazo: TarefaItem = { id: "p1", titulo: "Com prazo", projeto: "Aurora", responsavel: "Ana Ribeiro", prazo: "28 dez", prioridade: "alta", status: "todo", semPrazo: false };
  const semPrazo: TarefaItem = { id: "p2", titulo: "Sem prazo nenhum", projeto: "Cais", responsavel: "Ana Ribeiro", prazo: "—", prioridade: "normal", status: "todo", semPrazo: true };
  const deOutraPessoa: TarefaItem = { id: "p3", titulo: "Da Mariana", projeto: "Cais", responsavel: "Mariana Alves", prazo: "29 dez", prioridade: "normal", status: "todo", semPrazo: false };

  it("Sem prazo mostra a tarefa sem data, e só ela", async () => {
    renderTela(<TodoPage tarefas={[comPrazo, semPrazo]} />);

    await userEvent.click(screen.getByRole("button", { name: /Sem prazo/ }));

    expect(screen.getByText("Sem prazo nenhum")).toBeInTheDocument();
    expect(screen.queryByText("Com prazo")).toBeNull();
  });

  it("sem saber quem é a pessoa, a pílula Minhas fica desligada em vez de mostrar tudo", () => {
    renderTela(<TodoPage tarefas={[comPrazo, deOutraPessoa]} />);

    expect(screen.getByRole("button", { name: /Minhas/ })).toBeDisabled();
  });

  it("Minhas não traz a tarefa de quem tem o meu nome dentro do nome dela", async () => {
    renderTela(<TodoPage tarefas={[comPrazo, deOutraPessoa]} nomeDoUsuario="Ana Ribeiro" />);

    await userEvent.click(screen.getByRole("button", { name: /Minhas/ }));

    expect(screen.getByText("Com prazo")).toBeInTheDocument();
    expect(screen.queryByText("Da Mariana")).toBeNull();
  });
});
