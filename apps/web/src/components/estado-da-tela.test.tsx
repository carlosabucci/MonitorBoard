/**
 * O estado de erro de tela (#169).
 *
 * A regra que o teste prende: a falha só toma a tela quando não há nada para
 * mostrar. Com conteúdo em cache, o conteúdo fica — a faixa do topo já avisa.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EstadoDaTela } from "./estado-da-tela";

describe("EstadoDaTela", () => {
  it("sem dado e com falha, mostra o motivo e o botão de tentar de novo", async () => {
    const tentar = vi.fn();
    render(
      <EstadoDaTela falha vazio aoTentarDeNovo={tentar}>
        <p>lista</p>
      </EstadoDaTela>,
    );

    expect(screen.queryByText("lista")).not.toBeInTheDocument();
    expect(screen.getByText(/Não foi possível carregar esta tela agora/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(tentar).toHaveBeenCalledTimes(1);
  });

  it("com dado na tela, a falha não apaga o que já estava lá", () => {
    render(
      <EstadoDaTela falha vazio={false} aoTentarDeNovo={() => {}}>
        <p>lista</p>
      </EstadoDaTela>,
    );

    expect(screen.getByText("lista")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).not.toBeInTheDocument();
  });

  it("sem falha, a tela aparece normalmente", () => {
    render(
      <EstadoDaTela falha={false} vazio aoTentarDeNovo={() => {}}>
        <p>lista vazia de verdade</p>
      </EstadoDaTela>,
    );

    expect(screen.getByText("lista vazia de verdade")).toBeInTheDocument();
  });
});
