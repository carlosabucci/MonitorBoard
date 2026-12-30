/**
 * O botão "Nova tarefa" da tela nova abria um modal legado sem estilo, e o
 * clique não mostrava nada. O modal do kit tem de abrir, exigir o título e
 * entregar os campos para quem grava.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NovaTarefaModal } from "./nova-tarefa-modal";

const projetos = [{ id: "p1", nome: "Redesign do app" }];
const equipe = [{ id: "m1", nome: "Ana Ribeiro" }];

describe("NovaTarefaModal", () => {
  it("abre com os campos da referência", () => {
    render(<NovaTarefaModal aberto aoFechar={() => undefined} aoCriar={() => undefined} projetos={projetos} equipe={equipe} />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Tarefa")).toBeInTheDocument();
    expect(screen.getByLabelText("Projeto")).toBeInTheDocument();
    expect(screen.getByLabelText("Responsável")).toBeInTheDocument();
    expect(screen.getByLabelText("Prazo")).toBeInTheDocument();
    expect(screen.getByLabelText("Prioridade")).toBeInTheDocument();
    expect(screen.getByLabelText("Descrição")).toBeInTheDocument();
  });

  it("sem título, não cria e diz o motivo", async () => {
    const criar = vi.fn();
    render(<NovaTarefaModal aberto aoFechar={() => undefined} aoCriar={criar} />);

    await userEvent.click(screen.getByRole("button", { name: "Criar" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getByText("Informe o título da tarefa.")).toBeInTheDocument();
  });

  it("com título, entrega os campos e fecha", async () => {
    const criar = vi.fn();
    const fechar = vi.fn();
    render(<NovaTarefaModal aberto aoFechar={fechar} aoCriar={criar} projetos={projetos} equipe={equipe} />);

    await userEvent.type(screen.getByLabelText("Tarefa"), "Revisar tokens do ui-kit");
    await userEvent.selectOptions(screen.getByLabelText("Projeto"), "p1");
    await userEvent.selectOptions(screen.getByLabelText("Prioridade"), "alta");
    await userEvent.click(screen.getByRole("button", { name: "Criar" }));

    expect(criar).toHaveBeenCalledWith({
      titulo: "Revisar tokens do ui-kit",
      descricao: undefined,
      projetoId: "p1",
      responsavelId: undefined,
      prazo: undefined,
      prioridade: "alta",
      etiqueta: undefined,
    });
    expect(fechar).toHaveBeenCalled();
  });
});
