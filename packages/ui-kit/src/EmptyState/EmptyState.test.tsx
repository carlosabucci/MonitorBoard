import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("mostra título e descrição", () => {
    render(<EmptyState titulo="Nenhuma tarefa aqui" descricao="Crie a primeira para começar." />);
    expect(screen.getByText("Nenhuma tarefa aqui")).toBeInTheDocument();
    expect(screen.getByText("Crie a primeira para começar.")).toBeInTheDocument();
  });

  it("a ação é um botão de verdade e dispara", async () => {
    const aoClicar = vi.fn();
    render(<EmptyState titulo="Sem projetos" acao={{ rotulo: "Criar projeto", aoClicar }} />);
    await userEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    expect(aoClicar).toHaveBeenCalledTimes(1);
  });

  it("sem ação, não inventa botão", () => {
    render(<EmptyState titulo="Sem notificações" />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("a ilustração é decorativa", () => {
    const { container } = render(
      <EmptyState titulo="Sem dados" ilustracao={<svg />} />,
    );
    expect(container.querySelector(".mb-vazio__ilustracao")).toHaveAttribute("aria-hidden", "true");
  });

  it("sm não mostra ilustração, mesmo recebendo uma", () => {
    const { container } = render(
      <EmptyState tamanho="sm" titulo="Sem dados" ilustracao={<svg />} />,
    );
    expect(container.querySelector(".mb-vazio__ilustracao")).toBeNull();
    expect(container.querySelector(".mb-vazio")?.className).toContain("mb-vazio--sm");
  });

  it("sem violação séria de acessibilidade", async () => {
    const { container } = render(
      <div className="mb-ui">
        <EmptyState titulo="Nenhuma tarefa aqui" descricao="Crie a primeira para começar." acao={{ rotulo: "Nova tarefa", aoClicar: () => {} }} />
      </div>,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
