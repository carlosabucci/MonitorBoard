/**
 * A rosca é o gráfico do card de áreas em Relatórios. O que importa aqui: ela
 * desenha uma fatia por valor positivo, mostra o total no meio e não quebra
 * quando não há valor nenhum.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Rosca } from "./Rosca";

const fatias = [
  { rotulo: "Concluídas", valor: 62, cor: "#0f7a5a" },
  { rotulo: "Em andamento", valor: 32, cor: "#8a8a8a" },
  { rotulo: "A fazer", valor: 58, cor: "#d4d4d8" },
  { rotulo: "Atrasadas", valor: 9, cor: "#b45309" },
];

describe("Rosca", () => {
  it("mostra o total no centro e uma fatia por valor", () => {
    const { container } = render(<Rosca rotulo="Situação das tarefas" centro="161" centroNota="tarefas" fatias={fatias} />);

    expect(screen.getByText("161")).toBeInTheDocument();
    expect(screen.getByText("tarefas")).toBeInTheDocument();
    // anel de fundo + 4 fatias
    expect(container.querySelectorAll("circle")).toHaveLength(5);
  });

  it("não desenha fatia de valor zero", () => {
    const { container } = render(
      <Rosca rotulo="Situação" centro="1" fatias={[{ rotulo: "Concluídas", valor: 1, cor: "#0f7a5a" }, { rotulo: "Atrasadas", valor: 0, cor: "#b45309" }]} />,
    );

    expect(container.querySelectorAll("circle")).toHaveLength(2);
  });

  it("sem valor nenhum fica só o anel de fundo", () => {
    const { container } = render(<Rosca rotulo="Situação" centro="0" fatias={[]} />);

    expect(container.querySelectorAll("circle")).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Situação" })).toBeInTheDocument();
  });
});
