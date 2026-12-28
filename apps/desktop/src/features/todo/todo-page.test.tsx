/**
 * A tela de tarefas nasceu só de leitura: não dava para concluir, reabrir nem
 * excluir (#384). Estes testes prendem as três ações e a confirmação da
 * exclusão.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TodoPage, type TarefaItem } from "./todo-page";

const tarefas: TarefaItem[] = [
  { id: "t1", titulo: "Revisar proposta", projeto: "Aurora", responsavel: "Marina", prazo: "hoje", prioridade: "alta", status: "emAndamento" },
  { id: "t2", titulo: "Fechar contrato", projeto: "Cais", responsavel: "Rafael", prazo: "ontem", prioridade: "normal", status: "concluida" },
];

describe("TodoPage — ações", () => {
  it("concluir chama a ação com a tarefa certa", async () => {
    const concluir = vi.fn().mockResolvedValue(undefined);
    render(<TodoPage tarefas={tarefas} aoConcluir={concluir} />);

    await userEvent.click(screen.getByRole("button", { name: "Concluir" }));

    await waitFor(() => expect(concluir).toHaveBeenCalledTimes(1));
    expect(concluir.mock.calls[0][0].id).toBe("t1");
  });

  it("tarefa concluída mostra Reabrir, não Concluir", async () => {
    const reabrir = vi.fn().mockResolvedValue(undefined);
    render(<TodoPage tarefas={tarefas} aoReabrir={reabrir} />);

    expect(screen.queryByRole("button", { name: "Concluir" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reabrir" }));

    await waitFor(() => expect(reabrir).toHaveBeenCalledTimes(1));
    expect(reabrir.mock.calls[0][0].id).toBe("t2");
  });

  it("excluir pede confirmação antes de chamar", async () => {
    const excluir = vi.fn().mockResolvedValue(undefined);
    render(<TodoPage tarefas={tarefas} aoExcluir={excluir} />);

    await userEvent.click(screen.getAllByRole("button", { name: "Excluir" })[0]);
    expect(excluir).not.toHaveBeenCalled();

    const modal = within(await screen.findByRole("dialog"));
    expect(modal.getByText(/Revisar proposta/)).toBeInTheDocument();
    await userEvent.click(modal.getByRole("button", { name: "Excluir" }));

    await waitFor(() => expect(excluir).toHaveBeenCalledTimes(1));
    expect(excluir.mock.calls[0][0].id).toBe("t1");
  });

  it("erro de quem executa aparece na tela", async () => {
    const concluir = vi.fn().mockRejectedValue(new Error("Sem permissão"));
    render(<TodoPage tarefas={tarefas} aoConcluir={concluir} />);

    await userEvent.click(screen.getByRole("button", { name: "Concluir" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Sem permissão");
  });

  it("sem as ações, a coluna de ações não aparece", () => {
    render(<TodoPage tarefas={tarefas} />);
    expect(screen.queryByRole("button", { name: "Concluir" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
  });
});
