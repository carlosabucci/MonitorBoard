import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Painel } from "./Painel";

/**
 * #800: os controles do cabeçalho do Painel existiam desenhados e não faziam
 * nada. Aqui a prova é o clique chegar no app: Atualizar refaz as buscas, Nova
 * tarefa abre o modal. Sem comportamento, o controle não é renderizado.
 */
describe("Painel: controles do cabeçalho", () => {
  it("Atualizar dispara a recarga da tela", async () => {
    const aoAtualizar = vi.fn().mockResolvedValue(undefined);
    render(<Painel aoAtualizar={aoAtualizar} />);

    await userEvent.click(screen.getByRole("button", { name: /atualizar/i }));

    expect(aoAtualizar).toHaveBeenCalledTimes(1);
  });

  it("Atualizar fica ocupado enquanto a recarga roda e volta ao normal", async () => {
    let terminar: () => void = () => undefined;
    const aoAtualizar = vi.fn(() => new Promise<void>((resolve) => {
      terminar = resolve;
    }));
    render(<Painel aoAtualizar={aoAtualizar} />);
    const botao = screen.getByRole("button", { name: /atualizar/i });

    await userEvent.click(botao);
    expect(botao).toHaveAttribute("aria-busy", "true");

    terminar();
    expect(await screen.findByRole("button", { name: /atualizar/i })).not.toHaveAttribute("aria-busy");
  });

  it("Nova tarefa abre o modal", async () => {
    const aoNovaTarefa = vi.fn();
    render(<Painel aoNovaTarefa={aoNovaTarefa} />);

    await userEvent.click(screen.getByRole("button", { name: /nova tarefa/i }));

    expect(aoNovaTarefa).toHaveBeenCalledTimes(1);
  });

  it("sem comportamento ligado, os controles não são renderizados", () => {
    render(<Painel />);

    expect(screen.queryByRole("button", { name: /atualizar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /nova tarefa/i })).not.toBeInTheDocument();
  });
});
