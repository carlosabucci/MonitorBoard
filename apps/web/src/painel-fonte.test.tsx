/**
 * Os números do painel que passaram a ter fonte (#1034).
 *
 * Fora do modo de demonstração, cada bloco vem da rota que já existe: concluídas
 * e atrasadas das tarefas carregadas, a série do gráfico de `completedAt`, os
 * prazos de `dueDate` e o progresso de `/projects`. O que não tem fonte continua
 * como indisponível — o teste prende as duas metades.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { texto } from "@monitorboard/i18n";
import { Painel } from "./Painel";

describe("Painel — números com fonte", () => {
  it("concluídas e atrasadas da semana saem das tarefas", () => {
    render(
      <Painel
        tarefas={[]}
        resumoSemana={{ concluidas: 7, atrasadas: 2 }}
        aoTentarDeNovo={() => undefined}
      />,
    );

    // O número aparece no cartão do gráfico e na linha do resumo.
    expect(screen.getAllByText("7").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
  });

  it("a série do gráfico usa o que veio da API", () => {
    const { container } = render(
      <Painel
        tarefas={[]}
        serieConcluidas={{ atual: [1, 0, 2, 3, 1, 0, 0], anterior: [0, 1, 1, 2, 0, 1, 0] }}
        resumoSemana={{ concluidas: 7, atrasadas: 0 }}
        aoTentarDeNovo={() => undefined}
      />,
    );

    // Com série, o gráfico desenha as duas linhas; sem ela, o bloco cairia no
    // "sem fonte" e não haveria caminho nenhum.
    const caminhos = Array.from(container.querySelectorAll("svg path"));
    expect(caminhos.length).toBeGreaterThanOrEqual(2);
  });

  it("projetos e prazos aparecem quando a API manda", () => {
    render(
      <Painel
        tarefas={[]}
        projetosProgresso={[{ nome: "Onboarding", pct: 46, feitas: 11, total: 24 }]}
        prazosDaApi={[{ dia: "02", mes: "JAN", titulo: "Fechamento financeiro", dono: "Financeiro · Carla Nunes" }]}
        aoTentarDeNovo={() => undefined}
      />,
    );

    expect(screen.getAllByText("Onboarding").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Fechamento financeiro").length).toBeGreaterThan(0);
  });

  it("sem fonte nenhuma, os blocos dizem que não há dado em vez de inventar", () => {
    render(<Painel tarefas={[]} aoTentarDeNovo={() => undefined} />);

    // Três blocos sem fonte: gráfico, projetos e prazos.
    expect(screen.getAllByText(texto("painel.semFonte")).length).toBeGreaterThanOrEqual(3);
  });
});
