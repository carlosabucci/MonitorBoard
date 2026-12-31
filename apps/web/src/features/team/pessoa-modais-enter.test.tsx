/**
 * Enter nos modais da página da pessoa.
 *
 * Os dois formulários tinham `onSubmit`, mas os botões moram no rodapé do
 * `Modal`, fora do `<form>`, e nenhum dos dois tem botão de submit próprio: pela
 * especificação, um formulário assim não envia no Enter. O conserto liga o botão
 * primário ao formulário por `form`/`id`, como foi feito no modal de nova tarefa
 * (#1175).
 *
 * O jsdom não implementa o envio implícito do navegador, então o teste verifica
 * o que garante o comportamento lá: o botão é submit e está associado ao
 * formulário, e o envio do formulário salva. O X do canto também muda de nome:
 * antes se chamava "Cancelar" igual ao botão do rodapé.
 */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { FuncaoModal, NotaModal } from "./pessoa-modais";

const formulario = () => document.querySelector("form")!;

describe("NotaModal › Enter envia", () => {
  it("o botão de salvar é submit do formulário, e o X não se chama Cancelar", () => {
    render(<NotaModal aberto aoFechar={() => undefined} aoSalvar={vi.fn()} />);

    const salvar = screen.getByRole("button", { name: texto("pessoa.nota.salvar") });
    expect(salvar).toHaveAttribute("type", "submit");
    expect(salvar).toHaveAttribute("form", formulario().id);

    // O X e o botão do rodapé tinham o mesmo nome acessível.
    expect(screen.getByRole("button", { name: texto("comum.fechar") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("pessoa.cancelar") })).toHaveAttribute("type", "button");
  });

  it("enviar o formulário salva a nota", async () => {
    const salvar = vi.fn().mockResolvedValue(undefined);
    const fechar = vi.fn();
    render(<NotaModal aberto aoFechar={fechar} aoSalvar={salvar} />);

    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTitulo")), "Conversa de 1:1");
    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTexto")), "Combinamos o escopo.");
    fireEvent.submit(formulario());

    expect(salvar).toHaveBeenCalledWith({ titulo: "Conversa de 1:1", texto: "Combinamos o escopo." });
    await waitFor(() => expect(fechar).toHaveBeenCalled());
  });

  it("com a gravação no ar, um segundo envio não salva de novo", async () => {
    let liberar: () => void = () => undefined;
    const salvar = vi.fn(() => new Promise<void>((resolver) => { liberar = resolver; }));
    render(<NotaModal aberto aoFechar={() => undefined} aoSalvar={salvar} />);

    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTitulo")), "Título");
    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTexto")), "Texto");
    fireEvent.submit(formulario());
    fireEvent.submit(formulario());

    expect(salvar).toHaveBeenCalledTimes(1);
    liberar();
  });
});

describe("FuncaoModal › Enter envia", () => {
  it("o botão de salvar é submit do formulário, e o X não se chama Cancelar", () => {
    render(<FuncaoModal aberto aoFechar={() => undefined} departamentoAtual="Produto" aoSalvar={vi.fn()} />);

    const salvar = screen.getByRole("button", { name: texto("pessoa.funcao.salvar") });
    expect(salvar).toHaveAttribute("type", "submit");
    expect(salvar).toHaveAttribute("form", formulario().id);
    expect(screen.getByRole("button", { name: texto("comum.fechar") })).toBeInTheDocument();
  });

  it("enviar o formulário salva o departamento aparado", async () => {
    const salvar = vi.fn().mockResolvedValue(undefined);
    const fechar = vi.fn();
    render(<FuncaoModal aberto aoFechar={fechar} departamentoAtual="Produto" aoSalvar={salvar} />);

    const campo = screen.getByLabelText(texto("pessoa.funcao.departamento"));
    await userEvent.clear(campo);
    await userEvent.type(campo, "  Engenharia  ");
    fireEvent.submit(formulario());

    expect(salvar).toHaveBeenCalledWith("Engenharia");
    await waitFor(() => expect(fechar).toHaveBeenCalled());
  });
});
