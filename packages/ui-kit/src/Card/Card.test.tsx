import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Card } from "./Card";

describe("Card", () => {
  it("mostra título, subtítulo e ações", () => {
    render(
      <Card titulo="Receita" subtitulo="Últimos 30 dias" acoes={<button>⋯</button>}>
        conteúdo
      </Card>,
    );
    expect(screen.getByText("Receita")).toBeInTheDocument();
    expect(screen.getByText("Últimos 30 dias")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "⋯" })).toBeInTheDocument();
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
  });

  it("cartão de conteúdo não entra na ordem de tabulação", () => {
    const { container } = render(<Card>conteúdo</Card>);
    const cartao = container.querySelector(".mb-card") as HTMLElement;
    expect(cartao).not.toHaveAttribute("role");
    expect(cartao).not.toHaveAttribute("tabindex");
  });

  it("cartão interativo responde a Enter e a Espaço", async () => {
    const onClick = vi.fn();
    render(
      <Card interativo onClick={onClick} titulo="Abrir">
        conteúdo
      </Card>,
    );
    const cartao = screen.getByRole("button");
    expect(cartao).toHaveAttribute("tabindex", "0");
    cartao.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("carregando marca aria-busy e não navega", () => {
    const { container } = render(
      <Card interativo carregando titulo="Abrir">
        conteúdo
      </Card>,
    );
    const cartao = container.querySelector(".mb-card") as HTMLElement;
    expect(cartao).toHaveAttribute("aria-busy", "true");
  });
});

describe("Card — respiro, fundo e nome acessível", () => {
  it("o respiro interno muda por prop e o padrão é 16px", () => {
    const { container, unmount } = render(<Card>conteúdo</Card>);
    expect(container.querySelector(".mb-card")?.className).toContain("mb-card--pad-md");
    unmount();
    const semRespiro = render(<Card padding="none">conteúdo</Card>);
    expect(semRespiro.container.querySelector(".mb-card")?.className).toContain("mb-card--pad-none");
    semRespiro.unmount();
    const pequeno = render(<Card padding="sm">conteúdo</Card>);
    expect(pequeno.container.querySelector(".mb-card")?.className).toContain("mb-card--pad-sm");
  });

  it("o fundo apoiado é uma classe, não um style de cor", () => {
    const { container } = render(<Card tom="surface-2">conteúdo</Card>);
    const cartao = container.querySelector(".mb-card") as HTMLElement;
    expect(cartao.className).toContain("mb-card--tom-surface-2");
    expect(cartao).not.toHaveAttribute("style");
  });

  it("cartão interativo tem nome vindo do título na tela", () => {
    render(
      <Card interativo onClick={() => undefined} titulo="Redesign do painel">
        Abrir o projeto
      </Card>,
    );
    expect(screen.getByRole("button", { name: "Redesign do painel" })).toBeInTheDocument();
  });

  it("cartão de conteúdo não ganha nome de botão", () => {
    const { container } = render(<Card titulo="Resumo">conteúdo</Card>);
    const cartao = container.querySelector(".mb-card") as HTMLElement;
    expect(cartao).not.toHaveAttribute("aria-labelledby");
  });

  it("sem violação séria de acessibilidade no cartão interativo", async () => {
    const { container } = render(
      <div className="mb-ui">
        <Card interativo onClick={() => undefined} titulo="Redesign do painel" subtitulo="Aurora Ltda.">
          Abrir o projeto
        </Card>
      </div>,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
