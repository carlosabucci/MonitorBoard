import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { Badge, type BadgeTom } from "./Badge";

const tons: BadgeTom[] = ["neutral", "success", "warn", "danger"];

describe("Badge", () => {
  it("mostra o texto do estado como nome acessível", () => {
    render(<Badge>Concluída</Badge>);
    expect(screen.getByText("Concluída")).toBeInTheDocument();
  });

  it("aplica o tom e o tamanho pedidos", () => {
    const { container } = render(
      <Badge tom="success" tamanho="sm">
        Em dia
      </Badge>,
    );
    const pilula = container.querySelector(".mb-badge") as HTMLElement;
    expect(pilula.className).toContain("mb-badge--success");
    expect(pilula.className).toContain("mb-badge--sm");
  });

  it("a variante tingida pinta a pílula inteira", () => {
    const { container } = render(
      <Badge tom="success" variante="tingida" bolinha>
        Publicado
      </Badge>,
    );
    const pilula = container.querySelector(".mb-badge") as HTMLElement;
    expect(pilula.className).toContain("mb-badge--tingida");
    expect(pilula.className).toContain("mb-badge--success");
  });

  it("a variante lisa tira a pílula e fica com a bolinha e o texto", () => {
    const { container } = render(
      <Badge tom="success" variante="lisa" bolinha tamanho="sm">
        ativo
      </Badge>,
    );
    const selo = container.querySelector(".mb-badge") as HTMLElement;
    expect(selo.className).toContain("mb-badge--lisa");
    expect(selo.querySelector(".mb-badge__bolinha")).not.toBeNull();
    expect(screen.getByText("ativo")).toBeInTheDocument();
  });

  it("a bolinha é decorativa, não carrega informação", () => {
    const { container } = render(
      <Badge tom="danger" bolinha>
        Atrasada
      </Badge>,
    );
    const bolinha = container.querySelector(".mb-badge__bolinha") as HTMLElement;
    expect(bolinha).toHaveAttribute("aria-hidden", "true");
  });

  it("o estado é lido no texto, não na cor", () => {
    // Se alguém trocar o texto por um ponto colorido, este teste cai: a cor
    // sozinha não comunica estado para quem não distingue as cores.
    for (const tom of tons) {
      const { container } = render(
        <Badge tom={tom} bolinha>
          Estado {tom}
        </Badge>,
      );
      expect(container.textContent).toContain(`Estado ${tom}`);
    }
  });

  it("mostra o contador quando há", () => {
    render(
      <Badge contagem={3} bolinha>
        Abertas
      </Badge>,
    );
    expect(screen.getByText("+3")).toBeInTheDocument();
  });

  it("aceita rótulo acessível para texto abreviado", () => {
    render(<Badge rotulo="Concluída">OK</Badge>);
    expect(screen.getByLabelText("Concluída")).toBeInTheDocument();
  });

  it("não tem violação séria de acessibilidade em nenhum tom", async () => {
    for (const tom of tons) {
      const { container } = render(
        <div className="mb-ui">
          <Badge tom={tom} bolinha>
            Estado {tom}
          </Badge>
        </div>,
      );
      const resultado = await axe.run(container);
      const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serias, `tom ${tom}: ${serias.map((v) => v.id).join(", ")}`).toHaveLength(0);
    }
  });
});
