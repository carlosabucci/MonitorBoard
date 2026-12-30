import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Shimmer } from "./Shimmer";

describe("Shimmer", () => {
  it("anuncia o carregamento uma vez e esconde o brilho do leitor de tela", () => {
    render(<Shimmer />);
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveTextContent("Carregando…");
    expect(status.querySelector(".mb-shimmer__brilho")).toHaveAttribute("aria-hidden", "true");
  });

  it("aplica as medidas e o raio pedidos", () => {
    const { container } = render(<Shimmer width={120} height={40} rounded="full" />);
    const bloco = container.querySelector(".mb-shimmer") as HTMLElement;
    expect(bloco.style.width).toBe("120px");
    expect(bloco.style.height).toBe("40px");
    expect(bloco.style.borderRadius).toBe("999px");
  });

  it("animate={false} deixa o brilho parado", () => {
    const { container } = render(<Shimmer animate={false} />);
    expect(container.querySelector(".mb-shimmer")).toHaveClass("mb-shimmer--parado");
  });

  it("aceita rótulo próprio", () => {
    render(<Shimmer rotulo="Carregando o painel…" />);
    expect(screen.getByRole("status")).toHaveTextContent("Carregando o painel…");
  });
});
