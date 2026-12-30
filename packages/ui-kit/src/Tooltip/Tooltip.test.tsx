import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { Tooltip } from "./Tooltip";

describe("Tooltip", () => {
  it("fecha por padrão e abre no foco sem atraso", async () => {
    render(
      <Tooltip label="Exportar CSV">
        <button>Exportar</button>
      </Tooltip>,
    );
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    screen.getByRole("button", { name: "Exportar" }).focus();
    await waitFor(() => expect(screen.getByRole("tooltip")).toHaveTextContent("Exportar CSV"));
  });

  it("liga o balão ao alvo por aria-describedby", async () => {
    render(
      <Tooltip label="Exportar CSV">
        <button>Exportar</button>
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
        <button>Exportar</button>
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
        <button>Exportar</button>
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
        <button>Exportar</button>
      </Tooltip>,
    );
    await userEvent.hover(screen.getByRole("button", { name: "Exportar" }));
    await waitFor(() => expect(screen.getByRole("tooltip")).toBeInTheDocument());
  });

  it("aplica o lado pedido", async () => {
    render(
      <Tooltip label="Ajuda" side="bottom">
        <button>Ajuda</button>
      </Tooltip>,
    );
    screen.getByRole("button", { name: "Ajuda" }).focus();
    const balao = await screen.findByRole("tooltip");
    expect(balao.className).toContain("mb-tooltip--bottom");
  });

  it("sem violação séria de acessibilidade com o balão aberto", async () => {
    const { container } = render(
      <div className="mb-ui">
        <Tooltip label="Exportar CSV">
          <button>Exportar</button>
        </Tooltip>
      </div>,
    );
    screen.getByRole("button", { name: "Exportar" }).focus();
    await screen.findByRole("tooltip");
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
