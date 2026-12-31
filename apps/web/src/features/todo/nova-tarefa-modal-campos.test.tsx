/**
 * Os campos do modal de nova tarefa, um a um.
 *
 * A suíte vizinha garante que o modal abre, exige título e entrega projeto e
 * prioridade. Ficavam de fora justamente os campos que ninguém toca: responsável,
 * prazo, etiqueta e descrição. Cada um tem o seu `onChange`, e um `onChange` que
 * não grava nada no estado é invisível — o campo aceita a digitação, o formulário
 * abre e o dado some no caminho. Aqui cada campo é preenchido e conferido no que
 * chega a quem grava.
 */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";
import { NovaTarefaModal } from "./nova-tarefa-modal";

const projetos = [{ id: "p1", nome: "Redesign do app" }];
const equipe = [{ id: "m1", nome: "Ana Ribeiro" }];

function abrir(aoCriar: (dados: unknown) => Promise<void> | void, aoFechar = () => undefined) {
  return render(
    <NovaTarefaModal aberto aoFechar={aoFechar} aoCriar={aoCriar as never} projetos={projetos} equipe={equipe} />,
  );
}

describe("NovaTarefaModal › campos preenchidos", () => {
  it("leva responsável, prazo, etiqueta e descrição para quem grava", async () => {
    const criar = vi.fn();
    abrir(criar);

    await userEvent.type(screen.getByLabelText(texto("tarefas.coluna.tarefa")), "Revisar contraste do tema escuro");
    await userEvent.selectOptions(screen.getByLabelText(texto("tarefas.coluna.responsavel")), "m1");
    fireEvent.change(screen.getByLabelText(texto("tarefas.coluna.prazo")), { target: { value: "2026-12-31" } });
    await userEvent.selectOptions(screen.getByLabelText(texto("tarefas.campo.etiqueta")), "design");
    await userEvent.type(screen.getByLabelText(texto("tarefas.campo.descricao")), "  conferir os tokens  ");

    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.criar") }));

    expect(criar).toHaveBeenCalledWith({
      titulo: "Revisar contraste do tema escuro",
      // O espaço das pontas é digitado, não intenção: a descrição vai aparada.
      descricao: "conferir os tokens",
      projetoId: undefined,
      responsavelId: "m1",
      prazo: "2026-12-31",
      prioridade: "normal",
      etiqueta: "design",
    });
  });

  it("sem projetos nem equipe carregados, os selects somem e o resto funciona", async () => {
    const criar = vi.fn();
    render(<NovaTarefaModal aberto aoFechar={() => undefined} aoCriar={criar} />);

    // Select vazio é pior que select ausente: só teria o traço para escolher.
    expect(screen.queryByLabelText(texto("tarefas.coluna.projeto"))).not.toBeInTheDocument();
    expect(screen.queryByLabelText(texto("tarefas.coluna.responsavel"))).not.toBeInTheDocument();
    expect(screen.getByLabelText(texto("tarefas.coluna.prioridade"))).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(texto("tarefas.coluna.tarefa")), "Tarefa sem projeto");
    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.criar") }));

    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: "Tarefa sem projeto", projetoId: undefined, responsavelId: undefined }),
    );
  });
});

describe("NovaTarefaModal › erro e limpeza", () => {
  it("quando a criação falha, mostra o erro, não fecha e libera o botão", async () => {
    const fechar = vi.fn();
    const criar = vi.fn().mockRejectedValue(new Error("rede"));
    abrir(criar, fechar);

    await userEvent.type(screen.getByLabelText(texto("tarefas.coluna.tarefa")), "Tarefa que não grava");
    const botao = screen.getByRole("button", { name: texto("tarefas.criar") });
    await userEvent.click(botao);

    expect(await screen.findByText(texto("tarefas.nova.erro"))).toBeInTheDocument();
    expect(fechar).not.toHaveBeenCalled();
    // `salvando` volta para falso no `finally`: o botão não pode ficar girando.
    expect(screen.getByRole("button", { name: texto("tarefas.criar") })).not.toBeDisabled();
    // E o que foi digitado continua lá, para a pessoa tentar de novo.
    expect(screen.getByLabelText(texto("tarefas.coluna.tarefa"))).toHaveValue("Tarefa que não grava");
  });

  it("cancelar fecha e limpa: reabrir mostra o formulário vazio", async () => {
    const fechar = vi.fn();
    const { rerender } = abrir(() => undefined, fechar);

    await userEvent.type(screen.getByLabelText(texto("tarefas.coluna.tarefa")), "Rascunho abandonado");
    await userEvent.selectOptions(screen.getByLabelText(texto("tarefas.coluna.prioridade")), "alta");
    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.cancelar") }));

    expect(fechar).toHaveBeenCalledTimes(1);

    // Reabrir o mesmo modal não pode trazer o rascunho de volta.
    rerender(<NovaTarefaModal aberto aoFechar={fechar} aoCriar={() => undefined} projetos={projetos} equipe={equipe} />);
    expect(screen.getByLabelText(texto("tarefas.coluna.tarefa"))).toHaveValue("");
    expect(screen.getByLabelText(texto("tarefas.coluna.prioridade"))).toHaveValue("normal");
  });
});
