/**
 * Enter no formulário de nova tarefa (#1172).
 *
 * O rodapé do `Modal` fica fora do `<form>`, então o botão "Criar" não estava
 * ligado a ele e o Enter no título não enviava nada — o `onSubmit` do
 * formulário nunca rodava. O conserto liga o botão ao formulário por `id` e
 * `form`, que é o que faz o Enter funcionar.
 *
 * O jsdom não implementa o envio implícito do navegador (Enter no campo), então
 * aqui se testa o que o conserto garante e o que o jsdom consegue executar: o
 * botão é um submit de verdade, associado ao formulário, e o envio do
 * formulário cria a tarefa.
 */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";
import { NovaTarefaModal } from "./nova-tarefa-modal";

function abrir(aoCriar: (dados: unknown) => Promise<void> | void, aoFechar = () => undefined) {
  return render(<NovaTarefaModal aberto aoFechar={aoFechar} aoCriar={aoCriar as never} />);
}

describe("NovaTarefaModal › Enter envia (#1172)", () => {
  it("o botão Criar é submit do formulário, mesmo morando no rodapé do modal", () => {
    abrir(() => undefined);

    const formulario = document.querySelector("form");
    const criar = screen.getByRole("button", { name: texto("tarefas.criar") });

    expect(formulario).not.toBeNull();
    expect(criar).toHaveAttribute("type", "submit");
    // `form` é o que liga o botão ao formulário fora dele; sem isso o navegador
    // não tem por que enviar o formulário no Enter.
    expect(criar).toHaveAttribute("form", formulario?.id);
    // Cancelar não pode ser submit: dentro do modal, cancelar e enviar são opostos.
    expect(screen.getByRole("button", { name: texto("tarefas.cancelar") })).toHaveAttribute("type", "button");
  });

  it("enviar o formulário cria a tarefa com o que foi digitado", async () => {
    const criar = vi.fn();
    const fechar = vi.fn();
    abrir(criar, fechar);

    await userEvent.type(screen.getByLabelText(texto("tarefas.coluna.tarefa")), "Fechar o ciclo de foco");
    fireEvent.submit(document.querySelector("form")!);

    expect(criar).toHaveBeenCalledWith(expect.objectContaining({ titulo: "Fechar o ciclo de foco" }));
    // O `criar` é assíncrono: fechar acontece depois do `await` de quem grava.
    await waitFor(() => expect(fechar).toHaveBeenCalled());
  });

  it("clicar em Criar continua criando, agora pelo envio do formulário", async () => {
    const criar = vi.fn();
    abrir(criar);

    await userEvent.type(screen.getByLabelText(texto("tarefas.coluna.tarefa")), "Revisar a tela de tarefas");
    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.criar") }));

    expect(criar).toHaveBeenCalledTimes(1);
  });

  it("enquanto salva, um segundo envio não cria a tarefa duas vezes", async () => {
    let liberar: () => void = () => undefined;
    const criar = vi.fn(() => new Promise<void>((resolver) => { liberar = resolver; }));
    abrir(criar);

    await userEvent.type(screen.getByLabelText(texto("tarefas.coluna.tarefa")), "Tarefa demorada");
    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.criar") }));

    // A criação ainda está no ar: o botão gira e o clique é bloqueado, então o
    // Enter também não pode disparar um segundo envio.
    fireEvent.submit(document.querySelector("form")!);
    expect(criar).toHaveBeenCalledTimes(1);

    liberar();
  });
});
