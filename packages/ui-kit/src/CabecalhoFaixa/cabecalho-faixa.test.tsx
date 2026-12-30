/**
 * A estrutura da faixa de cabeçalho, que é o que o patch do cabeçalho mudou.
 *
 * O que estes testes prendem é a decisão de desenho, não a cor: **uma faixa só**,
 * com o título e as ações na primeira linha e a fileira de filtros na segunda,
 * dentro do mesmo `<header>` e sem filete de separação. Se alguém devolver os
 * filtros para o conteúdo, ou recolocar a borda, o teste reprova — e o defeito
 * que isso evita é o cabeçalho voltar a ter duas alturas diferentes entre telas.
 */
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { CabecalhoFaixa } from "./CabecalhoFaixa";
import { CabecalhoPagina } from "../Pagina/Pagina";

describe("CabecalhoFaixa", () => {
  it("põe a fileira de filtros dentro do mesmo header, como segunda linha", () => {
    const { container } = render(
      <CabecalhoFaixa titulo="Painel" meta="dados de demonstração" filtros={<button>Dez 21 – 27</button>}>
        <p>conteúdo</p>
      </CabecalhoFaixa>,
    );

    const header = container.querySelector("header");
    expect(header).not.toBeNull();
    // O filtro é filho do header, não do conteúdo: é isso que faz a faixa ter
    // uma linha de título e uma de filtros na mesma superfície.
    expect(header?.textContent).toContain("Dez 21 – 27");
    expect(header?.contains(container.querySelector("p"))).toBe(false);
  });

  it("não tem filete embaixo: a faixa é uma superfície só", () => {
    const { container } = render(<CabecalhoFaixa titulo="Painel" />);
    const header = container.querySelector("header") as HTMLElement;
    expect(header.style.borderBottom).toBe("");
  });

  it("sem filtros, a segunda linha não existe", () => {
    const { container } = render(<CabecalhoFaixa titulo="Painel" />);
    const header = container.querySelector("header") as HTMLElement;
    // Só a linha do título: nenhum bloco extra com padding de filtros.
    expect(header.children.length).toBe(1);
  });
});

describe("CabecalhoPagina", () => {
  it("mantém título, ações e filtros na mesma faixa", () => {
    const { container } = render(
      <CabecalhoPagina
        titulo="Tarefas"
        subtitulo="12 abertas"
        acoes={<button>Nova tarefa</button>}
        filtros={<button>Minhas</button>}
      />,
    );

    const faixa = container.firstElementChild as HTMLElement;
    expect(faixa.textContent).toContain("Tarefas");
    expect(faixa.textContent).toContain("Nova tarefa");
    expect(faixa.textContent).toContain("Minhas");
  });
});
