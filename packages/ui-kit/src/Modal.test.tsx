import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

describe("Modal", () => {
  it("não renderiza nada quando fechado", () => {
    render(
      <Modal aberto={false} onFechar={() => {}} titulo="Nova tarefa">
        corpo
      </Modal>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("aberto vira um diálogo modal nomeado pelo título e leva o foco para dentro", async () => {
    render(
      <Modal aberto onFechar={() => {}} titulo="Nova tarefa" descricao="Preencha os campos">
        <button>Confirmar</button>
      </Modal>,
    );
    const dialogo = screen.getByRole("dialog", { name: "Nova tarefa" });
    expect(dialogo).toHaveAttribute("aria-modal", "true");
    expect(screen.getByText("Preencha os campos")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirmar" })).toHaveFocus());
  });

  it("Esc fecha", async () => {
    const onFechar = vi.fn();
    render(
      <Modal aberto onFechar={onFechar} titulo="Nova tarefa">
        corpo
      </Modal>,
    );
    await userEvent.keyboard("{Escape}");
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("clique no fundo fecha, clique no cartão não", async () => {
    const onFechar = vi.fn();
    render(
      <Modal aberto onFechar={onFechar} titulo="Nova tarefa">
        <p>corpo</p>
      </Modal>,
    );
    await userEvent.click(screen.getByText("corpo"));
    expect(onFechar).not.toHaveBeenCalled();
    const fundo = document.querySelector(".mb-modal__fundo") as HTMLElement;
    await userEvent.click(fundo);
    expect(onFechar).toHaveBeenCalledTimes(1);
  });
});
