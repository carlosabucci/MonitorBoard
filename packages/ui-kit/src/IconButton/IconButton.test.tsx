import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("usa o rótulo como nome acessível e título", () => {
    render(<IconButton rotulo="Mais ações" icone={<span>⋯</span>} />);
    const botao = screen.getByRole("button", { name: "Mais ações" });
    expect(botao).toHaveAttribute("title", "Mais ações");
  });

  it("é type=button por padrão, para não submeter formulário sem querer", () => {
    render(<IconButton rotulo="Fechar" icone={<span>×</span>} />);
    expect(screen.getByRole("button", { name: "Fechar" })).toHaveAttribute("type", "button");
  });

  it("tom perigo entra na classe e o clique dispara", async () => {
    const onClick = vi.fn();
    render(<IconButton rotulo="Excluir" tom="perigo" icone={<span>🗑</span>} onClick={onClick} />);
    const botao = screen.getByRole("button", { name: "Excluir" });
    expect(botao.className).toContain("mb-iconbtn--perigo");
    await userEvent.click(botao);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("o ícone é decoração: fica fora da árvore de acessibilidade", () => {
    const { container } = render(<IconButton rotulo="Mais ações" icone={<svg data-testid="ico" />} />);
    const envelope = container.querySelector(".mb-iconbtn__icon");
    expect(envelope).toHaveAttribute("aria-hidden", "true");
    expect(envelope?.querySelector("[data-testid='ico']")).toBeTruthy();
  });

  it("desabilitado não dispara e não recebe foco", async () => {
    const onClick = vi.fn();
    render(<IconButton rotulo="Excluir" icone={<svg />} disabled onClick={onClick} />);
    const botao = screen.getByRole("button", { name: "Excluir" });
    expect(botao).toBeDisabled();
    await userEvent.click(botao);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("Enter e Espaço acionam", async () => {
    const onClick = vi.fn();
    render(<IconButton rotulo="Abrir" icone={<svg />} onClick={onClick} />);
    screen.getByRole("button", { name: "Abrir" }).focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it.each(["neutro", "perigo"] as const)("sem violação séria de axe no tom %s", async (tom) => {
    const { container } = render(<IconButton rotulo="Mais ações" icone={<svg />} tom={tom} />);
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
