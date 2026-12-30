import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

const TONS = ["neutro", "fantasma", "perigo"] as const;
const TAMANHOS = ["sm", "md", "lg"] as const;
const FORMATOS = ["redondo", "quadrado"] as const;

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

  it("a matriz de tom × tamanho × formato vira uma classe de cada eixo", () => {
    for (const tom of TONS) {
      for (const tamanho of TAMANHOS) {
        for (const formato of FORMATOS) {
          const { unmount } = render(
            <IconButton
              rotulo="Mais ações"
              icone={<svg />}
              tom={tom}
              tamanho={tamanho}
              formato={formato}
            />,
          );
          const classes = screen.getByRole("button", { name: "Mais ações" }).className;
          expect(classes).toContain(`mb-iconbtn--${tom}`);
          expect(classes).toContain(`mb-iconbtn--${tamanho}`);
          expect(classes).toContain(`mb-iconbtn--${formato}`);
          unmount();
        }
      }
    }
  });

  it("o tamanho do ícone é independente do tamanho do alvo", () => {
    render(<IconButton rotulo="Abrir" icone={<svg />} tamanho="sm" tamanhoIcone={22} />);
    expect(screen.getByRole("button", { name: "Abrir" }).className).toContain("mb-iconbtn--ico-22");
  });

  it("o ícone é decoração: fica fora da árvore de acessibilidade", () => {
    const { container } = render(
      <IconButton rotulo="Mais ações" icone={<svg data-testid="ico" />} />,
    );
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

  it("carregando anuncia ocupado, mantém o foco e não dispara", async () => {
    const onClick = vi.fn();
    render(<IconButton rotulo="Atualizar" icone={<svg />} carregando onClick={onClick} />);
    const botao = screen.getByRole("button", { name: "Atualizar" });
    expect(botao).toHaveAttribute("aria-busy", "true");
    expect(botao).not.toBeDisabled();
    botao.focus();
    expect(botao).toHaveFocus();
    await userEvent.click(botao);
    expect(onClick).not.toHaveBeenCalled();
    expect(botao.className).toContain("mb-iconbtn--loading");
  });

  it("Enter e Espaço acionam", async () => {
    const onClick = vi.fn();
    render(<IconButton rotulo="Abrir" icone={<svg />} onClick={onClick} />);
    screen.getByRole("button", { name: "Abrir" }).focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it.each(TONS)("sem violação séria de axe no tom %s", async (tom) => {
    const { container } = render(<IconButton rotulo="Mais ações" icone={<svg />} tom={tom} />);
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
