/**
 * O gráfico de linhas é compartilhado por financeiro e relatórios. O que
 * importa aqui: uma linha por série, ponto em cada rótulo da primeira série,
 * eixo com marcas redondas e legenda opcional.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GraficoLinhas } from "./GraficoLinhas";

const rotulos = ["S1", "S2", "S3"];
const series = [
  { nome: "Concluídas", valores: [8, 12, 9], cor: "#0f7a5a" },
  { nome: "Semana anterior", valores: [6, 9, 10], cor: "#c7c7cc", tracejada: true },
];

describe("GraficoLinhas", () => {
  it("desenha uma curva por série, sem ponto em cima de cada rótulo", () => {
    const { container } = render(<GraficoLinhas rotulo="Tarefas por semana" rotulos={rotulos} series={series} />);

    const caminhos = [...container.querySelectorAll("path")];
    expect(caminhos).toHaveLength(2);
    // O mockup desenha curva (cúbica) e não marca cada ponto com círculo.
    expect(caminhos[0].getAttribute("d")).toContain("C");
    expect(caminhos[0].getAttribute("d")).not.toContain("L");
    expect(container.querySelectorAll("circle")).toHaveLength(0);
    expect(screen.getByRole("img", { name: "Tarefas por semana" })).toBeInTheDocument();
  });

  it("mostra a legenda das séries por padrão e esconde quando pedem", () => {
    const { rerender } = render(<GraficoLinhas rotulo="Tarefas" rotulos={rotulos} series={series} />);
    expect(screen.getByText("Concluídas")).toBeInTheDocument();
    expect(screen.getByText("Semana anterior")).toBeInTheDocument();

    rerender(<GraficoLinhas rotulo="Tarefas" rotulos={rotulos} series={series} legenda={false} />);
    expect(screen.queryByText("Semana anterior")).not.toBeInTheDocument();
  });

  it("fecha o eixo num topo redondo e aplica o formatador", () => {
    const { container } = render(
      <GraficoLinhas rotulo="Tarefas" rotulos={["S1", "S2"]} series={[{ nome: "Tarefas", valores: [9, 7], cor: "#0f7a5a" }]} formatarEixo={(v) => `${v}`} />,
    );

    // maior valor 9 sobe para topo 12, com marcas de 3 em 3
    const marcas = [...container.querySelectorAll("text")]
      .map((t) => t.textContent ?? "")
      .filter((t) => /^\d+$/.test(t));
    expect(marcas).toEqual(["12", "9", "6", "3", "0"]);
  });

  it("com quatro marcas, usa passo redondo e deixa a linha passar do topo", () => {
    const { container } = render(
      <GraficoLinhas
        rotulo="Tarefas"
        rotulos={["S1", "S2"]}
        series={[{ nome: "Tarefas", valores: [66, 52], cor: "#0f7a5a" }]}
        formatarEixo={(v) => `${v}`}
        marcas={4}
      />,
    );

    // 66 pede passo 20: marcas 60 · 40 · 20 · 0, como a referência dos Relatórios
    const marcas = [...container.querySelectorAll("text")]
      .map((t) => t.textContent ?? "")
      .filter((t) => /^\d+$/.test(t));
    expect(marcas).toEqual(["60", "40", "20", "0"]);
  });
});
