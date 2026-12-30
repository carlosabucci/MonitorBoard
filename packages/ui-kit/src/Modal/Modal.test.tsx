import { useState } from "react";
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

  it("digitar no modal não perde o foco a cada letra", async () => {
    const onFechar = vi.fn();
    function Formulario() {
      const [texto, setTexto] = useState("");
      return (
        <Modal aberto onFechar={() => onFechar()} titulo="Nova tarefa">
          <input aria-label="Título" value={texto} onChange={(e) => setTexto(e.target.value)} />
        </Modal>
      );
    }
    render(<Formulario />);
    await waitFor(() => expect(screen.getByLabelText("Título")).toHaveFocus());
    await userEvent.type(screen.getByLabelText("Título"), "Fechamento");
    expect(screen.getByLabelText("Título")).toHaveValue("Fechamento");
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

describe("Modal — nome, descrição e fechar pelo véu", () => {
  it("o nome vem do título na tela (aria-labelledby), não de um aria-label paralelo", () => {
    render(
      <Modal aberto onFechar={() => {}} titulo="Nova tarefa" descricao="Preencha os campos">
        corpo
      </Modal>,
    );
    const dialogo = screen.getByRole("dialog", { name: "Nova tarefa" });
    const titulo = screen.getByRole("heading", { name: "Nova tarefa" });
    expect(dialogo).toHaveAttribute("aria-labelledby", titulo.id);
    expect(dialogo).not.toHaveAttribute("aria-label");
    expect(dialogo).toHaveAccessibleDescription("Preencha os campos");
  });

  it("com fecharNoVeu={false} o clique no véu não fecha", async () => {
    const onFechar = vi.fn();
    render(
      <Modal aberto onFechar={onFechar} titulo="Excluir conta" fecharNoVeu={false}>
        <p>corpo</p>
      </Modal>,
    );
    const fundo = document.querySelector(".mb-modal__fundo") as HTMLElement;
    await userEvent.click(fundo);
    expect(onFechar).not.toHaveBeenCalled();
  });
});
