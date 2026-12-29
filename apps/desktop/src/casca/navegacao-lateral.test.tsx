/**
 * Navegação da lateral por teclado e por leitor de tela (#170).
 *
 * O que dá para provar em jsdom: o item é um controle de verdade (botão), entra
 * na ordem do Tab, ativa com Enter e Espaço, e a tela atual é anunciada por
 * `aria-current`. O anel de foco é CSS e tem teste próprio no ui-kit.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { GrupoNavegacao, ItemNavegacao } from "./NavegacaoLateral";

const item = (extra: Partial<Parameters<typeof ItemNavegacao>[0]> = {}) => (
  <ItemNavegacao rotulo="Tarefas" icone={<svg aria-hidden="true" />} ativo={false} aoAbrir={() => undefined} {...extra} />
);

describe("ItemNavegacao", () => {
  it("é um botão, não um div clicável", () => {
    render(item());
    const botao = screen.getByRole("button", { name: "Tarefas" });
    expect(botao.tagName).toBe("BUTTON");
    expect(botao).toHaveAttribute("type", "button");
  });

  it("marca a tela atual com aria-current e só ela", () => {
    render(
      <GrupoNavegacao rotulo="Navegação principal">
        {item({ ativo: true })}
        {item({ rotulo: "Projetos" })}
      </GrupoNavegacao>,
    );
    expect(screen.getByRole("button", { name: "Tarefas" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Projetos" })).not.toHaveAttribute("aria-current");
  });

  it("o grupo é uma região de navegação com nome", () => {
    render(<GrupoNavegacao rotulo="Navegação principal">{item()}</GrupoNavegacao>);
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(nav).toBeInTheDocument();
  });

  it("o Tab alcança o item e Enter abre a tela", async () => {
    const aoAbrir = vi.fn();
    render(
      <GrupoNavegacao rotulo="Navegação principal">
        {item({ aoAbrir })}
        {item({ rotulo: "Projetos" })}
      </GrupoNavegacao>,
    );

    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Tarefas" })).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(aoAbrir).toHaveBeenCalledTimes(1);
  });

  it("Espaço também ativa, como em qualquer botão", async () => {
    const aoAbrir = vi.fn();
    render(item({ aoAbrir }));
    screen.getByRole("button", { name: "Tarefas" }).focus();
    await userEvent.keyboard(" ");
    expect(aoAbrir).toHaveBeenCalledTimes(1);
  });

  it("o ícone é decoração e o contador entra no nome do item", () => {
    render(item({ contador: 3, classeContador: "red-badge" }));
    const botao = screen.getByRole("button", { name: /Tarefas/ });
    // O SVG não vira nome acessível; o contador, sim: quem não vê o selo
    // precisa saber que há 3 itens novos.
    expect(botao).toHaveTextContent("3");
    expect(botao.querySelector(".nav-icon")).toHaveAttribute("aria-hidden", "true");
    expect(botao.querySelector(".nav-count")).toHaveClass("red-badge");
  });

  it("sem contador não sobra número no nome", () => {
    render(item());
    expect(screen.getByRole("button", { name: "Tarefas" })).toHaveTextContent(/^Tarefas$/);
  });
});
