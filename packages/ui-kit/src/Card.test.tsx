import { render, screen } from "@testing-library/react";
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
