import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Menu, type MenuProps } from "./Menu";

function abrir(props: Partial<MenuProps> = {}) {
  const itens = [
    { rotulo: "Editar", onSelect: vi.fn() },
    { rotulo: "Duplicar", onSelect: vi.fn() },
    { rotulo: "Excluir", onSelect: vi.fn(), perigo: true },
  ];
  const utils = render(
    <Menu
      rotulo="Ações da tarefa"
      itens={itens}
      gatilho={(p) => (
        <button {...p} type="button">
          ⋯
        </button>
      )}
      {...props}
    />,
  );
  return { ...utils, itens };
}

describe("Menu", () => {
  it("começa fechado e anuncia o estado no gatilho", () => {
    abrir();
    const gatilho = screen.getByRole("button", { name: "⋯" });
    expect(gatilho).toHaveAttribute("aria-haspopup", "menu");
    expect(gatilho).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("abre no clique e escolhe um item, fechando em seguida", async () => {
    const { itens } = abrir();
    await userEvent.click(screen.getByRole("button", { name: "⋯" }));
    expect(screen.getByRole("menu", { name: "Ações da tarefa" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: "Editar" }));
    expect(itens[0].onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("fecha com Esc e devolve o foco ao gatilho", async () => {
    abrir();
    const gatilho = screen.getByRole("button", { name: "⋯" });
    await userEvent.click(gatilho);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await waitFor(() => expect(gatilho).toHaveFocus());
  });

  it("seta para baixo leva o foco ao próximo item", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "⋯" }));
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Editar" })).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Duplicar" })).toHaveFocus();
  });

  it("clique fora fecha o menu", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "⋯" }));
    await userEvent.click(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
