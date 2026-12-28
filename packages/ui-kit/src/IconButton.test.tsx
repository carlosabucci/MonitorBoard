import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
});
