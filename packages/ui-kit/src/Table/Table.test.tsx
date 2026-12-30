import type { ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";
import { Table, type Coluna } from "./Table";

type Tarefa = { id: string; titulo: string; prazo: number };

const linhas: Tarefa[] = [
  { id: "t1", titulo: "Revisar contrato", prazo: 3 },
  { id: "t2", titulo: "Fechar sprint", prazo: 1 },
  { id: "t3", titulo: "Publicar release", prazo: 2 },
];

const colunas: Coluna<Tarefa>[] = [
  { chave: "titulo", titulo: "Tarefa", render: (l) => l.titulo },
  { chave: "prazo", titulo: "Prazo", render: (l) => l.prazo, comparar: (a, b) => a.prazo - b.prazo },
];

function tabela(props: Partial<ComponentProps<typeof Table<Tarefa>>> = {}) {
  return render(<Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" {...props} />);
}

describe("Table", () => {
  it("renderiza o cabeçalho e as linhas com nome acessível", () => {
    tabela();
    expect(screen.getByRole("table", { name: "Tarefas" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(linhas.length + 1);
    expect(screen.getByText("Revisar contrato")).toBeInTheDocument();
  });

  it("ordena pela coluna que tem comparar e alterna a direção", async () => {
    tabela();
    const cabecalho = screen.getByRole("columnheader", { name: /Prazo/ });
    const botao = screen.getByRole("button", { name: /Prazo/ });
    await userEvent.click(botao);
    expect(cabecalho).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Fechar sprint");
    await userEvent.click(botao);
    expect(cabecalho).toHaveAttribute("aria-sort", "descending");
    expect(screen.getAllByRole("row")[1]).toHaveTextContent("Revisar contrato");
  });

  it("coluna sem comparar não vira botão de ordenação", () => {
    tabela();
    expect(screen.queryByRole("button", { name: /Tarefa/ })).not.toBeInTheDocument();
  });

  it("seleciona uma linha e avisa quem consome", async () => {
    const aoSelecionar = vi.fn();
    tabela({ selecionavel: true, aoSelecionar });
    await userEvent.click(screen.getByRole("checkbox", { name: "Selecionar linha t2" }));
    expect(aoSelecionar).toHaveBeenCalledWith(["t2"]);
  });

  it("mostra o vazio quando não há linha", () => {
    tabela({ linhas: [], vazio: "Nenhuma tarefa aqui" });
    expect(screen.getByText("Nenhuma tarefa aqui")).toBeInTheDocument();
  });

  it("carregando anuncia ocupado", () => {
    tabela({ carregando: true });
    expect(screen.getByRole("table", { name: "Tarefas" })).toHaveAttribute("aria-busy", "true");
  });
});

describe("Table — nome pela legenda", () => {
  it("a tabela tem `caption` com o rótulo, e a legenda fica oculta na tela", () => {
    const { container } = render(
      <Table
        colunas={[{ chave: "nome", titulo: "Nome", render: (l: { id: string; nome: string }) => l.nome }]}
        linhas={[{ id: "1", nome: "Ana" }]}
        chave={(l) => l.id}
        rotulo="Tarefas"
      />,
    );
    const legenda = container.querySelector("caption");
    expect(legenda).toHaveTextContent("Tarefas");
    expect(legenda).toHaveClass("mb-oculto");
    // O nome acessível continua o mesmo, agora vindo do caption.
    expect(screen.getByRole("table", { name: "Tarefas" })).toBeInTheDocument();
    expect(screen.getByRole("table")).not.toHaveAttribute("aria-label");
  });

  it("sem rótulo não sai legenda vazia", () => {
    const { container } = render(
      <Table
        colunas={[{ chave: "nome", titulo: "Nome", render: (l: { id: string; nome: string }) => l.nome }]}
        linhas={[{ id: "1", nome: "Ana" }]}
        chave={(l) => l.id}
        rotulo=""
      />,
    );
    // Legenda vazia é pior que nenhuma: o leitor de tela anuncia "tabela" sem
    // nome nenhum e o `caption` ocupa espaço na árvore de acessibilidade.
    expect(container.querySelector("caption")).toBeNull();
  });
});

describe("Table — densidade, cabeçalho grudado e número", () => {
  const numericas: Coluna<Tarefa>[] = [
    { chave: "titulo", titulo: "Tarefa", render: (l) => l.titulo },
    { chave: "prazo", titulo: "Prazo", render: (l) => l.prazo, alinhar: "direita", comparar: (a, b) => a.prazo - b.prazo },
  ];

  it("densidade normal é 40px e compacta é 32px", () => {
    const normal = render(<Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" />);
    expect((normal.container.querySelector(".mb-table") as HTMLElement).style.getPropertyValue("--mb-row-h")).toBe("40px");
    normal.unmount();
    const compacta = render(
      <Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" densidade="compacta" />,
    );
    expect((compacta.container.querySelector(".mb-table") as HTMLElement).style.getPropertyValue("--mb-row-h")).toBe("32px");
  });

  it("alturaLinha vence a densidade", () => {
    const { container } = render(
      <Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" densidade="compacta" alturaLinha={52} />,
    );
    expect((container.querySelector(".mb-table") as HTMLElement).style.getPropertyValue("--mb-row-h")).toBe("52px");
  });

  it("cabeçalho grudado liga a área de rolagem", () => {
    const { container } = render(
      <Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" stickyHeader />,
    );
    expect(container.querySelector(".mb-table")?.className).toContain("mb-table--grudado");
    const scroller = container.querySelector(".mb-table__scroller") as HTMLElement;
    expect(scroller.style.overflowY).toBe("auto");
    expect(scroller.style.maxHeight).toBe("440px");
  });

  it("sem cabeçalho grudado a tabela curta não vira área de rolagem", () => {
    const { container } = render(<Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" />);
    const scroller = container.querySelector(".mb-table__scroller") as HTMLElement;
    expect(scroller.style.overflowY).toBe("");
  });

  it("coluna alinhada à direita é numérica: tabular-nums e texto à direita", () => {
    const { container } = render(<Table colunas={numericas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" />);
    const celula = container.querySelectorAll(".mb-table__td")[1] as HTMLElement;
    expect(celula.className).toContain("mb-table__celula--numero");
    expect(celula.style.textAlign).toBe("right");
    const texto = container.querySelectorAll(".mb-table__td")[0] as HTMLElement;
    expect(texto.className).not.toContain("mb-table__celula--numero");
  });
});

describe("Table — acessibilidade", () => {
  it("sem violação séria no tema claro", async () => {
    const { container } = render(
      <div className="mb-ui" data-mb-tema="claro">
        <Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" selecionavel aoAbrirLinha={() => undefined} />
      </div>,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });

  it("sem violação séria no tema escuro", async () => {
    const { container } = render(
      <div className="mb-ui" data-mb-tema="escuro">
        <Table colunas={colunas} linhas={linhas} chave={(l) => l.id} rotulo="Tarefas" selecionavel aoAbrirLinha={() => undefined} />
      </div>,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });

  it("a linha clicável entra na ordem de tabulação e abre com Enter", async () => {
    const aoAbrirLinha = vi.fn();
    tabela({ aoAbrirLinha });
    const linha = screen.getAllByRole("row")[1];
    expect(linha).toHaveAttribute("tabindex", "0");
    linha.focus();
    await userEvent.keyboard("{Enter}");
    expect(aoAbrirLinha).toHaveBeenCalledWith(linhas[0]);
  });
});
