import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { Skeleton } from "./Skeleton";

describe("Skeleton", () => {
  it("anuncia o carregamento uma vez e esconde as barras", () => {
    const { container } = render(<Skeleton />);
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    expect(container.querySelectorAll(".mb-skeleton__barra")).toHaveLength(1);
    expect(container.querySelector(".mb-skeleton__barra")).toHaveAttribute("aria-hidden", "true");
  });

  it("aceita um rótulo próprio", () => {
    render(<Skeleton rotulo="Carregando tarefas…" />);
    expect(screen.getByText("Carregando tarefas…")).toBeInTheDocument();
  });

  it("parágrafo de N linhas com a última a 60%", () => {
    const { container } = render(<Skeleton linhas={3} />);
    const barras = Array.from(container.querySelectorAll(".mb-skeleton__barra")) as HTMLElement[];
    expect(barras).toHaveLength(3);
    expect(barras[0].style.width).toBe("100%");
    expect(barras[2].style.width).toBe("60%");
  });

  it("respeita largura, altura e raio pedidos", () => {
    const { container } = render(<Skeleton width={120} height={24} raio={999} />);
    const barra = container.querySelector(".mb-skeleton__barra") as HTMLElement;
    expect(barra.style.width).toBe("120px");
    expect(barra.style.height).toBe("24px");
    expect(barra.style.borderRadius).toBe("999px");
  });

  it("sem violação séria de acessibilidade", async () => {
    const { container } = render(
      <div className="mb-ui">
        <Skeleton linhas={2} />
      </div>,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
