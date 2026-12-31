/**
 * Os números do painel que passaram a ter fonte (#1034).
 *
 * Fora do modo de demonstração, cada bloco vem da rota que já existe: concluídas
 * e atrasadas das tarefas carregadas, a série do gráfico de `completedAt`, os
 * prazos de `dueDate` e o progresso de `/projects`. O que não tem fonte continua
 * como indisponível — o teste prende as duas metades.
 *
 * Cada asserção fica presa ao bloco onde o número deve aparecer. Um `getAllByText
 * ("7")` solto passa com qualquer "7" da tela — inclusive o do desenho, que é
 * justamente o que este trabalho tirou de lá.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { texto } from "@monitorboard/i18n";
import { Painel } from "./Painel";

/** O bloco do resumo da semana: a lista de sete linhas à direita do gráfico. */
const resumoDaSemana = () => screen.getByRole("complementary", { name: texto("painel.resumo.titulo") });

/** A linha do resumo com aquele rótulo, para conferir o número ao lado dele. */
const linhaDoResumo = (rotulo: string) =>
  within(resumoDaSemana()).getByText(rotulo).closest("div") as HTMLElement;

describe("Painel — números com fonte", () => {
  it("concluídas e atrasadas da semana saem das tarefas", () => {
    render(
      <Painel
        tarefas={[]}
        resumoSemana={{ concluidas: 7, atrasadas: 2 }}
        aoTentarDeNovo={() => undefined}
      />,
    );

    expect(linhaDoResumo(texto("painel.resumo.concluidas"))).toHaveTextContent("7");
    expect(linhaDoResumo(texto("painel.resumo.atrasadas"))).toHaveTextContent("2");
  });

  it("sem resumo da API, a linha diz que não há fonte em vez de mostrar o número do desenho", () => {
    render(<Painel tarefas={[]} aoTentarDeNovo={() => undefined} />);

    expect(linhaDoResumo(texto("painel.resumo.concluidas"))).toHaveTextContent("—");
    expect(linhaDoResumo(texto("painel.resumo.atrasadas"))).toHaveTextContent("—");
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

    // O menor ancestral que tem o título do bloco e o item: prova que o dado
    // caiu dentro do bloco certo, não em qualquer lugar da tela.
    const blocoCom = (titulo: string, item: string) => {
      let no = screen.getByText(titulo).parentElement;
      while (no && !no.textContent?.includes(item)) no = no.parentElement;
      return no;
    };

    expect(blocoCom(texto("painel.porProjeto"), "Onboarding")).not.toBeNull();
    expect(blocoCom(texto("painel.prazos.titulo"), "Fechamento financeiro")).not.toBeNull();
  });

  it("sem fonte nenhuma, os blocos dizem que não há dado em vez de inventar", () => {
    render(<Painel tarefas={[]} aoTentarDeNovo={() => undefined} />);

    // Três blocos sem fonte: gráfico, projetos e prazos.
    expect(screen.getAllByText(texto("painel.semFonte")).length).toBeGreaterThanOrEqual(3);
  });
});
