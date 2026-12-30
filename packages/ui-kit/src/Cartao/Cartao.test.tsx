/**
 * Cartões do painel (#171).
 *
 * O título do cartão era um `div`: a tela tinha um `h1` no cabeçalho e mais
 * nada, então quem navega por título no leitor de tela não achava as seções.
 * Aqui o contrato é simples: título vira `h2`, sem título não sobra heading.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CartaoPainel } from "./Cartao";

describe("CartaoPainel", () => {
  it("o título é um heading de seção (h2)", () => {
    render(
      <CartaoPainel titulo="Próximos prazos">
        <p>conteúdo</p>
      </CartaoPainel>,
    );
    const titulo = screen.getByRole("heading", { level: 2, name: "Próximos prazos" });
    expect(titulo.tagName).toBe("H2");
  });

  it("sem título não sobra heading vazio", () => {
    render(
      <CartaoPainel>
        <p>conteúdo</p>
      </CartaoPainel>,
    );
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("o subtítulo e as ações continuam onde estavam", () => {
    render(
      <CartaoPainel titulo="Resumo" subtitulo="esta semana" acoes={<button type="button">Ver</button>}>
        <p>conteúdo</p>
      </CartaoPainel>,
    );
    expect(screen.getByText("esta semana")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver" })).toBeInTheDocument();
  });
});

describe("CartaoPainel — nível do título", () => {
  it("cartão dentro de cartão pede nível 3, sem repetir o 2", () => {
    render(
      <CartaoPainel titulo="Equipe" nivel={3}>
        <p>conteúdo</p>
      </CartaoPainel>,
    );
    expect(screen.getByRole("heading", { level: 3, name: "Equipe" }).tagName).toBe("H3");
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });
});
