/**
 * Cancelar e salvar nos modais da página da pessoa.
 *
 * A suíte vizinha prende a validação da nota e a falha de gravação. Ficavam de
 * fora os dois caminhos que fecham o formulário: cancelar (que tem de limpar o
 * que foi digitado, senão o rascunho reaparece na próxima abertura) e salvar com
 * sucesso. Sem eles, `limpar` e o `fechar` dos dois modais nunca rodavam.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { FuncaoModal, NotaModal } from "./pessoa-modais";

describe("NotaModal › fechar", () => {
  it("cancelar fecha e limpa: reabrir não traz o rascunho de volta", async () => {
    const fechar = vi.fn();
    const { rerender } = render(<NotaModal aberto aoFechar={fechar} aoSalvar={vi.fn()} />);

    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTitulo")), "Rascunho");
    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTexto")), "Texto que não vai ficar");
    // Dois "Cancelar": o X do canto (o modal troca o rótulo de fechar) e o do rodapé.
    await userEvent.click(screen.getAllByRole("button", { name: texto("pessoa.cancelar") }).slice(-1)[0]!);

    expect(fechar).toHaveBeenCalledTimes(1);

    rerender(<NotaModal aberto aoFechar={fechar} aoSalvar={vi.fn()} />);
    expect(screen.getByLabelText(texto("pessoa.nota.campoTitulo"))).toHaveValue("");
    expect(screen.getByLabelText(texto("pessoa.nota.campoTexto"))).toHaveValue("");
  });

  it("salvar com sucesso entrega a nota aparada e fecha", async () => {
    const salvar = vi.fn().mockResolvedValue(undefined);
    const fechar = vi.fn();
    render(<NotaModal aberto aoFechar={fechar} aoSalvar={salvar} />);

    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTitulo")), "  Conversa de 1:1  ");
    await userEvent.type(screen.getByLabelText(texto("pessoa.nota.campoTexto")), "  Combinamos revisar o escopo.  ");
    await userEvent.click(screen.getByRole("button", { name: texto("pessoa.nota.salvar") }));

    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ titulo: "Conversa de 1:1", texto: "Combinamos revisar o escopo." }));
    await waitFor(() => expect(fechar).toHaveBeenCalled());
  });
});

describe("FuncaoModal › fechar", () => {
  it("cancelar devolve o departamento de hoje", async () => {
    const fechar = vi.fn();
    const { rerender } = render(<FuncaoModal aberto aoFechar={fechar} departamentoAtual="Produto" aoSalvar={vi.fn()} />);

    const campo = screen.getByLabelText(texto("pessoa.funcao.departamento"));
    await userEvent.clear(campo);
    await userEvent.type(campo, "Outra área");
    // Dois "Cancelar": o X do canto (o modal troca o rótulo de fechar) e o do rodapé.
    await userEvent.click(screen.getAllByRole("button", { name: texto("pessoa.cancelar") }).slice(-1)[0]!);

    expect(fechar).toHaveBeenCalledTimes(1);

    rerender(<FuncaoModal aberto aoFechar={fechar} departamentoAtual="Produto" aoSalvar={vi.fn()} />);
    expect(screen.getByLabelText(texto("pessoa.funcao.departamento"))).toHaveValue("Produto");
  });

  it("salvar com sucesso entrega o departamento aparado e fecha", async () => {
    const salvar = vi.fn().mockResolvedValue(undefined);
    const fechar = vi.fn();
    render(<FuncaoModal aberto aoFechar={fechar} departamentoAtual="Produto" aoSalvar={salvar} />);

    const campo = screen.getByLabelText(texto("pessoa.funcao.departamento"));
    await userEvent.clear(campo);
    await userEvent.type(campo, "  Engenharia  ");
    await userEvent.click(screen.getByRole("button", { name: texto("pessoa.funcao.salvar") }));

    await waitFor(() => expect(salvar).toHaveBeenCalledWith("Engenharia"));
    await waitFor(() => expect(fechar).toHaveBeenCalled());
  });

  it("quando a gravação falha, mostra o erro e não fecha", async () => {
    const salvar = vi.fn().mockRejectedValue(new Error("sem permissão"));
    const fechar = vi.fn();
    render(<FuncaoModal aberto aoFechar={fechar} departamentoAtual="Produto" aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: texto("pessoa.funcao.salvar") }));

    expect(await screen.findByRole("alert")).toHaveTextContent(texto("pessoa.funcao.erro"));
    expect(fechar).not.toHaveBeenCalled();
  });
});
