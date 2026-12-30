import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { Menu, type MenuItem, type MenuProps } from "./Menu";

function abrir(props: Partial<MenuProps> = {}) {
  const itens: MenuItem[] = [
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

function rect(parcial: Partial<DOMRect>): DOMRect {
  return {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
    ...parcial,
  } as DOMRect;
}

function medir(gatilho: DOMRect, painel: DOMRect) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains("mb-menu") ? painel : gatilho;
  });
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

  it("End vai para o último item e Home volta para o primeiro", async () => {
    abrir();
    await userEvent.click(screen.getByRole("button", { name: "⋯" }));
    const itens = screen.getAllByRole("menuitem");
    itens[0].focus();
    await userEvent.keyboard("{End}");
    expect(itens[itens.length - 1]).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(itens[0]).toHaveFocus();
  });

  it("item desabilitado não dispara a ação", async () => {
    const onSelect = vi.fn();
    render(
      <Menu
        rotulo="Ações"
        itens={[{ rotulo: "Arquivar", onSelect, desabilitado: true }]}
        gatilho={(p) => (
          <button {...p} type="button">
            ⋯
          </button>
        )}
        abertoInicial
      />,
    );
    const item = screen.getByRole("menuitem", { name: "Arquivar" });
    expect(item).toBeDisabled();
    await userEvent.click(item);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("separador não é item: não recebe foco nem entra na navegação por seta", async () => {
    render(
      <Menu
        rotulo="Ações"
        itens={[
          { rotulo: "Editar", onSelect: vi.fn() },
          { separador: true },
          { rotulo: "Excluir", onSelect: vi.fn(), perigo: true },
        ]}
        gatilho={(p) => (
          <button {...p} type="button">
            ⋯
          </button>
        )}
        abertoInicial
      />,
    );
    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getAllByRole("menuitem")).toHaveLength(2);
    const [primeiro, segundo] = screen.getAllByRole("menuitem");
    primeiro.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(segundo).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(primeiro).toHaveFocus();
  });

  it("o atalho aparece à direita e fica fora do nome acessível do item", () => {
    render(
      <Menu
        rotulo="Ações"
        itens={[{ rotulo: "Editar", atalho: "Ctrl+E", onSelect: vi.fn() }]}
        gatilho={(p) => (
          <button {...p} type="button">
            ⋯
          </button>
        )}
        abertoInicial
      />,
    );
    const item = screen.getByRole("menuitem", { name: "Editar" });
    const atalho = item.querySelector(".mb-menu__atalho");
    expect(atalho).toHaveTextContent("Ctrl+E");
    expect(atalho).toHaveAttribute("aria-hidden", "true");
  });

  it("sem espaço à direita, o menu abre para a esquerda", async () => {
    medir(
      rect({ left: 170, right: 200, top: 100, bottom: 132 }),
      rect({ width: 236, height: 200 }),
    );
    const { container } = render(
      <Menu
        rotulo="Ações"
        itens={[{ rotulo: "Editar", onSelect: vi.fn() }]}
        gatilho={(p) => (
          <button {...p} type="button">
            ⋯
          </button>
        )}
        abertoInicial
      />,
    );
    await waitFor(() =>
      expect(container.querySelector(".mb-menu")?.className).toContain("mb-menu--esquerda"),
    );
  });

  it("sem espaço embaixo, o menu abre para cima", async () => {
    medir(
      rect({ left: 900, right: 1000, top: 700, bottom: 732 }),
      rect({ width: 236, height: 200 }),
    );
    const { container } = render(
      <Menu
        rotulo="Ações"
        itens={[{ rotulo: "Editar", onSelect: vi.fn() }]}
        gatilho={(p) => (
          <button {...p} type="button">
            ⋯
          </button>
        )}
        abertoInicial
      />,
    );
    await waitFor(() =>
      expect(container.querySelector(".mb-menu")?.className).toContain("mb-menu--acima"),
    );
  });

  it("o lado e o alinhamento pedidos vencem a medição", async () => {
    medir(
      rect({ left: 900, right: 1000, top: 100, bottom: 132 }),
      rect({ width: 236, height: 200 }),
    );
    const { container } = render(
      <Menu
        rotulo="Ações"
        itens={[{ rotulo: "Editar", onSelect: vi.fn() }]}
        gatilho={(p) => (
          <button {...p} type="button">
            ⋯
          </button>
        )}
        abertoInicial
        lado="cima"
        alinhamento="inicio"
      />,
    );
    await waitFor(() => {
      const classes = container.querySelector(".mb-menu")?.className ?? "";
      expect(classes).toContain("mb-menu--acima");
      expect(classes).toContain("mb-menu--esquerda");
    });
  });

  it("sem violação séria de axe com o menu aberto", async () => {
    const { container } = render(
      <Menu
        rotulo="Ações"
        itens={[
          { rotulo: "Editar", atalho: "Ctrl+E", onSelect: vi.fn() },
          { separador: true },
          { rotulo: "Excluir", onSelect: vi.fn(), perigo: true },
        ]}
        gatilho={(p) => (
          <button {...p} type="button">
            ⋯
          </button>
        )}
        abertoInicial
      />,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
