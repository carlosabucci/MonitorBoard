import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { Tooltip } from "./Tooltip";

describe("Tooltip", () => {
  it("fecha por padrão e abre no foco sem atraso", async () => {
    render(
      <Tooltip label="Exportar CSV">
        <button type="button">Exportar</button>
      </Tooltip>,
    );
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    screen.getByRole("button", { name: "Exportar" }).focus();
    await waitFor(() => expect(screen.getByRole("tooltip")).toHaveTextContent("Exportar CSV"));
  });

  it("liga o balão ao alvo por aria-describedby", async () => {
    render(
      <Tooltip label="Exportar CSV">
        <button type="button">Exportar</button>
      </Tooltip>,
    );
    const botao = screen.getByRole("button", { name: "Exportar" });
    botao.focus();
    const balao = await screen.findByRole("tooltip");
    await waitFor(() => expect(botao).toHaveAttribute("aria-describedby", balao.id));
  });

  it("Esc fecha o balão", async () => {
    render(
      <Tooltip label="Exportar CSV">
        <button type="button">Exportar</button>
      </Tooltip>,
    );
    screen.getByRole("button", { name: "Exportar" }).focus();
    await screen.findByRole("tooltip");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("blur fecha", async () => {
    render(
      <Tooltip label="Exportar CSV">
        <button type="button">Exportar</button>
      </Tooltip>,
    );
    const botao = screen.getByRole("button", { name: "Exportar" });
    botao.focus();
    await screen.findByRole("tooltip");
    botao.blur();
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("hover abre com atraso configurado", async () => {
    render(
      <Tooltip label="Exportar CSV" delay={10}>
        <button type="button">Exportar</button>
      </Tooltip>,
    );
    await userEvent.hover(screen.getByRole("button", { name: "Exportar" }));
    await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument());
  });

  it("aplica o lado pedido", async () => {
    render(
      <Tooltip label="Ajuda" side="bottom">
        <button type="button">Ajuda</button>
      </Tooltip>,
    );
    screen.getByRole("button", { name: "Ajuda" }).focus();
    const balao = await screen.findByRole("tooltip");
    expect(balao.className).toContain("mb-tooltip--bottom");
  });

  it("as quatro direções desenham a seta no lado do alvo", async () => {
    for (const side of ["top", "right", "bottom", "left"] as const) {
      const { unmount } = render(
        <Tooltip label="Ajuda" side={side}>
          <button type="button">Ajuda</button>
        </Tooltip>,
      );
      screen.getByRole("button", { name: "Ajuda" }).focus();
      const balao = await screen.findByRole("tooltip");
      const seta = balao.querySelector(".mb-tooltip__seta");
      expect(seta, `seta em ${side}`).not.toBeNull();
      expect(seta).toHaveAttribute("aria-hidden", "true");
      expect(balao.className).toContain(`mb-tooltip--${side}`);
      unmount();
    }
  });

  it("o balão nunca abre fora da janela", async () => {
    // Alvo colado no canto superior esquerdo: sem a folga de 8px, o balão
    // nasceria em coordenada negativa e metade dele ficaria fora da tela.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: 0,
      height: 0,
      toJSON: () => ({}),
    } as DOMRect);

    render(
      <Tooltip label="Ajuda">
        <button type="button">Ajuda</button>
      </Tooltip>,
    );
    screen.getByRole("button", { name: "Ajuda" }).focus();
    const balao = await screen.findByRole("tooltip");
    await waitFor(() => expect(balao.style.top).toBe("8px"));
    expect(balao.style.left).toBe("8px");
  });

  it("sem violação séria de acessibilidade com o balão aberto", async () => {
    const { container } = render(
      <div className="mb-ui">
        <Tooltip label="Exportar CSV">
          <button type="button">Exportar</button>
        </Tooltip>
      </div>,
    );
    screen.getByRole("button", { name: "Exportar" }).focus();
    await screen.findByRole("tooltip");
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });

  /**
   * O tooltip clonava o alvo e passava os próprios handlers e o próprio ref,
   * apagando os de quem usa o componente: um `onMouseEnter` ou um `ref` no
   * filho simplesmente não rodava.
   */
  it("não engole o handler nem o ref do filho", async () => {
    const aoEntrar = vi.fn();
    const ref = { current: null as HTMLButtonElement | null };

    render(
      <Tooltip label="Exportar CSV">
        <button ref={ref} type="button" onMouseEnter={aoEntrar}>
          Exportar
        </button>
      </Tooltip>,
    );

    const botao = screen.getByRole("button", { name: "Exportar" });
    expect(ref.current).toBe(botao);

    await userEvent.hover(botao);

    expect(aoEntrar).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole("tooltip")).toHaveTextContent("Exportar CSV"));
  });
});
