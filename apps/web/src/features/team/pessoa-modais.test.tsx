/**
 * Os formulários dos menus de seção da página da pessoa. O caminho feliz está
 * no teste da página; aqui fica o que a página não vê: campo vazio não grava, e
 * falha de gravação mantém o formulário aberto com o que foi digitado.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FuncaoModal, NotaModal } from "./pessoa-modais";

describe("NotaModal", () => {
  it("sem título e sem texto, não grava e diz os dois motivos", async () => {
    const salvar = vi.fn();
    render(<NotaModal aberto aoFechar={() => undefined} aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: "Salvar nota" }));

    expect(salvar).not.toHaveBeenCalled();
    expect(screen.getByText("Informe o título da nota.")).toBeInTheDocument();
    expect(screen.getByText("Escreva a nota.")).toBeInTheDocument();
  });

  it("quando a gravação falha, o formulário fica aberto com o erro", async () => {
    const salvar = vi.fn().mockRejectedValue(new Error("sem rede"));
    const fechar = vi.fn();
    render(<NotaModal aberto aoFechar={fechar} aoSalvar={salvar} />);

    await userEvent.type(screen.getByLabelText("Título"), "1:1");
    await userEvent.type(screen.getByLabelText("Nota"), "Pediu troca de time.");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nota" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar a nota.");
    expect(fechar).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Título")).toHaveValue("1:1");
  });
});

describe("FuncaoModal", () => {
  it("abre com o departamento de hoje e entrega o novo", async () => {
    const salvar = vi.fn();
    const fechar = vi.fn();
    render(<FuncaoModal aberto aoFechar={fechar} departamentoAtual="Design" aoSalvar={salvar} />);

    const campo = screen.getByLabelText("Departamento");
    expect(campo).toHaveValue("Design");
    await userEvent.clear(campo);
    await userEvent.type(campo, "Produto");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(salvar).toHaveBeenCalledWith("Produto");
    expect(fechar).toHaveBeenCalled();
  });
});
