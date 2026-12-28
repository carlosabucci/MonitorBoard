import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("expõe o texto como nome acessível e dispara onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Salvar</Button>);
    const botao = screen.getByRole("button", { name: "Salvar" });
    await userEvent.click(botao);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("aplica a variante e o tamanho pedidos", () => {
    render(
      <Button variante="primaria" tamanho="sm">
        Criar
      </Button>,
    );
    const botao = screen.getByRole("button", { name: "Criar" });
    expect(botao.className).toContain("mb-btn--primaria");
    expect(botao.className).toContain("mb-btn--sm");
  });

  it("carregando desabilita o botão e anuncia ocupado", () => {
    render(<Button carregando>Enviando</Button>);
    const botao = screen.getByRole("button", { name: "Enviando" });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute("aria-busy", "true");
  });

  it("não dispara onClick quando desabilitado", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Apagar
      </Button>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
