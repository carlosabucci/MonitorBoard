/**
 * A lista de Tarefas: paginação, busca e os resumos da lateral (#790).
 *
 * A página mede 58,73% de funções e 69,23% de ramos. O que já estava preso eram
 * as ações da linha e alguns filtros; o que faltava é o recorte da lista (busca,
 * dez por página, página presa ao filtro) e os números que a lateral conta.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it } from "vitest";
import { TodoPage, type TarefaItem } from "./todo-page";

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

/** Doze tarefas: uma atrasada, uma concluída hoje, o resto aberto. */
const HOJE = new Date();
const SEMANA = new Date(HOJE.getTime() - 2 * 24 * 60 * 60 * 1000);

const TAREFAS: TarefaItem[] = [
  ...Array.from({ length: 10 }, (_, i) => ({
    id: `t${i + 1}`,
    titulo: `Tarefa ${i + 1}`,
    responsavel: i === 0 ? "Ana Ribeiro" : "Bruno Salles",
    projeto: i % 2 === 0 ? "Portal" : "App",
    prazo: `${i + 1} dez`,
    prioridade: "normal" as const,
    status: "todo" as const,
  })),
  {
    id: "t11",
    titulo: "Contrato atrasado",
    responsavel: "Ana Ribeiro",
    projeto: "Portal",
    prazo: "ontem",
    prioridade: "alta" as const,
    status: "emAndamento" as const,
    atrasada: true,
  },
  {
    id: "t12",
    titulo: "Entrega fechada",
    responsavel: "Carla Dias",
    projeto: "App",
    prazo: "hoje",
    prioridade: "normal" as const,
    status: "concluida" as const,
    concluidaEm: SEMANA.toISOString(),
  },
];

function montar(props: Partial<Parameters<typeof TodoPage>[0]> = {}) {
  return renderTela(<TodoPage tarefas={TAREFAS} nomeDoUsuario="Ana Ribeiro" {...props} />);
}

function titulosNaTabela() {
  const tabela = screen.getByRole("table", { name: texto("tarefas.titulo") });
  return TAREFAS.filter((t) => within(tabela).queryAllByText(t.titulo).length > 0).map((t) => t.titulo);
}

async function buscar(termo: string) {
  await userEvent.type(screen.getByLabelText(texto("tarefas.buscar")), termo);
}

describe("Tarefas — busca", () => {
  it("acha pelo título e mostra quantas sobraram", async () => {
    montar();
    await buscar("Contrato");

    expect(
      screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 1, total: 1 })),
    ).toBeInTheDocument();
    expect(titulosNaTabela()).toEqual(["Contrato atrasado"]);
  });

  it("acha pelo nome do responsável", async () => {
    montar();
    await buscar("Carla");

    expect(titulosNaTabela()).toEqual(["Entrega fechada"]);
  });

  it("acha pelo projeto", async () => {
    montar();
    await buscar("Portal");

    // As cinco do projeto Portal, contando a atrasada.
    expect(
      screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 6, total: 6 })),
    ).toBeInTheDocument();
  });
});

describe("Tarefas — paginação", () => {
  it("mostra dez por página e diz quantas estão na tela", () => {
    montar();

    expect(
      screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 10, total: 12 })),
    ).toBeInTheDocument();
  });

  it("a segunda página traz o resto", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.pagina.proxima") }));

    expect(
      screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 2, total: 12 })),
    ).toBeInTheDocument();
    expect(titulosNaTabela()).toEqual(["Contrato atrasado", "Entrega fechada"]);
  });

  it("buscar volta para a primeira página, senão a tela fica numa página que não existe", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: texto("tarefas.pagina.proxima") }));

    await buscar("Tarefa 1");

    expect(
      screen.getByText(texto("tarefas.mostrando", undefined, { mostrando: 2, total: 2 })),
    ).toBeInTheDocument();
  });
});

describe("Tarefas — resumos", () => {
  it("o cabeçalho conta abertas e concluídas da semana", () => {
    montar();

    // Doze tarefas, uma concluída: onze abertas.
    expect(
      screen.getByText(texto("tarefas.resumo", undefined, { abertas: 11, concluidas: 1 })),
    ).toBeInTheDocument();
  });

  it("a busca que falha com tarefa na tela não esconde a lista", () => {
    montar({ falha: true });

    // A regra do ConteudoDaTela é `falha && vazio`: com dado na mão a lista fica.
    expect(titulosNaTabela()).toHaveLength(10);
  });
});
