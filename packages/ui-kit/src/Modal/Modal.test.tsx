import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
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

describe("Modal — medidas do design e X do cabeçalho", () => {
  it("o X fecha e tem nome acessível próprio", async () => {
    const onFechar = vi.fn();
    render(
      <Modal aberto onFechar={onFechar} titulo="Nova tarefa">
        <button>Confirmar</button>
      </Modal>,
    );
    const x = screen.getByRole("button", { name: "Fechar" });
    await userEvent.click(x);
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("o nome do X chega traduzido de quem usa", () => {
    render(
      <Modal aberto onFechar={() => {}} titulo="New task" rotuloFechar="Close">
        corpo
      </Modal>,
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("as três larguras do design viram classe: sm 480, md 622, lg 760", () => {
    // O modal vive num portal, no `body`: procurar dentro do container do
    // render não acha nada.
    const { unmount } = render(
      <Modal aberto onFechar={() => {}} titulo="a" tamanho="sm">
        corpo
      </Modal>,
    );
    expect(document.querySelector(".mb-modal")?.className).toContain("mb-modal--sm");
    unmount();
    const md = render(
      <Modal aberto onFechar={() => {}} titulo="a">
        corpo
      </Modal>,
    );
    expect(document.querySelector(".mb-modal")?.className).toContain("mb-modal--md");
    md.unmount();
    const lg = render(
      <Modal aberto onFechar={() => {}} titulo="a" tamanho="lg">
        corpo
      </Modal>,
    );
    expect(document.querySelector(".mb-modal")?.className).toContain("mb-modal--lg");
  });

  it("o foco entra no conteúdo, não no X", async () => {
    render(
      <Modal aberto onFechar={() => {}} titulo="Nova tarefa">
        <input aria-label="Título" />
      </Modal>,
    );
    await waitFor(() => expect(screen.getByLabelText("Título")).toHaveFocus());
  });
});

describe("Modal — acessibilidade", () => {
  it("sem violação séria com o diálogo aberto", async () => {
    render(
      <Modal aberto onFechar={() => {}} titulo="Nova tarefa" descricao="O que precisa ser feito." acoes={<button>Criar</button>}>
        <input aria-label="Título" />
      </Modal>,
    );
    await waitFor(() => expect(screen.getByLabelText("Título")).toHaveFocus());
    const resultado = await axe.run(document.body);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
