import { render, screen } from "@testing-library/react";
import axe from "axe-core";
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

  it("carregando mantém o foco, anuncia ocupado e não dispara onClick", async () => {
    const onClick = vi.fn();
    render(
      <Button carregando onClick={onClick}>
        Enviando
      </Button>,
    );
    const botao = screen.getByRole("button", { name: "Enviando" });
    // Ocupado não tira o botão do foco: quem navega por teclado não perde o lugar.
    expect(botao).not.toBeDisabled();
    expect(botao).toHaveAttribute("aria-busy", "true");
    expect(botao).toHaveAttribute("aria-disabled", "true");
    botao.focus();
    expect(botao).toHaveFocus();
    await userEvent.click(botao);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("Enter e Espaço acionam o botão", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Confirmar</Button>);
    const botao = screen.getByRole("button", { name: "Confirmar" });
    botao.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it.each(["primaria", "secundaria", "fantasma"] as const)("sem violação séria de axe na variante %s", async (variante) => {
    const { container } = render(<Button variante={variante}>Salvar</Button>);
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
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
