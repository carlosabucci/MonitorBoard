import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

const VARIANTES = ["primaria", "secundaria", "fantasma", "perigo"] as const;
const TAMANHOS = ["sm", "md", "lg"] as const;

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

  it("a matriz de variantes × tamanhos vira uma classe de cada eixo", () => {
    for (const variante of VARIANTES) {
      for (const tamanho of TAMANHOS) {
        const { unmount } = render(
          <Button variante={variante} tamanho={tamanho}>
            Salvar
          </Button>,
        );
        const classes = screen.getByRole("button", { name: "Salvar" }).className;
        expect(classes).toContain(`mb-btn--${variante}`);
        expect(classes).toContain(`mb-btn--${tamanho}`);
        unmount();
      }
    }
  });

  it("larguraTotal entra como classe própria", () => {
    render(<Button larguraTotal>Salvar</Button>);
    expect(screen.getByRole("button", { name: "Salvar" }).className).toContain(
      "mb-btn--largura-total",
    );
  });

  it("o ícone fica à esquerda por padrão e à direita quando pedido", () => {
    const { unmount } = render(<Button icone={<svg data-testid="ico" />}>Filtrar</Button>);
    const esquerda = screen.getByRole("button", { name: "Filtrar" });
    expect(esquerda.firstElementChild).toBe(esquerda.querySelector(".mb-btn__icon"));
    unmount();

    render(
      <Button icone={<svg data-testid="ico" />} iconePosicao="direita">
        Abrir
      </Button>,
    );
    const direita = screen.getByRole("button", { name: "Abrir" });
    expect(direita.lastElementChild).toBe(direita.querySelector(".mb-btn__icon"));
  });

  it("o ícone é decoração: fica fora da árvore de acessibilidade", () => {
    render(<Button icone={<svg />}>Filtrar</Button>);
    expect(
      screen.getByRole("button", { name: "Filtrar" }).querySelector(".mb-btn__icon"),
    ).toHaveAttribute("aria-hidden", "true");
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

  it("carregando mantém o rótulo no lugar: é o que segura a largura do botão", () => {
    render(<Button carregando>Salvar</Button>);
    const botao = screen.getByRole("button", { name: "Salvar" });
    const rotulo = botao.querySelector(".mb-btn__label");
    // O rótulo continua no DOM e com o texto: quem mede a largura do botão mede
    // o rótulo. Só a visibilidade cai, via classe de carregamento.
    expect(botao.className).toContain("mb-btn--loading");
    expect(rotulo).toHaveTextContent("Salvar");
    expect(rotulo).toBeVisible();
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

  it.each(VARIANTES)("sem violação séria de axe na variante %s", async (variante) => {
    const { container } = render(<Button variante={variante}>Salvar</Button>);
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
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
