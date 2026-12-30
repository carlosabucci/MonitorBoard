/**
 * A página da pessoa segue o `detalhe.html`: cinco números, o projeto atual, a
 * linha do tempo e os blocos da coluna da direita.
 *
 * Estes testes prendem o que a tela mostra com dado de verdade e o que ela faz
 * quando não há dado: as notas de RH vêm da API e o bloco diz "Nenhuma" quando
 * a lista está vazia, em vez de sumir calado.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, type Task } from "../../api";
import type { MembroEquipe } from "./team-page";

const { getNotes } = vi.hoisted(() => ({ getNotes: vi.fn() }));
// O `ApiError` é a classe real: o teste tem que rejeitar com o mesmo tipo que a
// tela usa para decidir permissão, não com um `Error` genérico.
vi.mock("../../api", async (original) => ({
  ...(await original<typeof import("../../api")>()),
  hrApi: { getNotes },
}));

import { PersonPage } from "./person-page";

const membro: MembroEquipe = {
  id: "u-001",
  nome: "Ana Ribeiro",
  iniciais: "AR",
  cargo: "Product Designer",
  departamento: "Design",
  papel: "admin",
  email: "ana@inserth.com",
  ultimoAcesso: "hoje 09:02",
  situacao: "ativo",
  desde: "mar 2025",
  horasSemana: 32,
  carga: 88,
};

const agora = new Date();
const dia = (dias: number) => {
  const d = new Date(agora);
  d.setDate(d.getDate() + dias);
  return d.toISOString();
};

const tarefa = (id: string, extra: Partial<Task>): Task => ({
  id,
  title: `Tarefa ${id}`,
  tag: "Design",
  tagClass: "tag-design",
  date: "Hoje",
  assigneeInitials: "AR",
  assigneeColor: "#6d5efc",
  done: false,
  assigneeId: "u-001",
  assigneeName: "Ana Ribeiro",
  ...extra,
});

const tarefas: Task[] = [
  ...Array.from({ length: 9 }, (_, i) =>
    tarefa(`aberta-${i}`, { status: "todo", projectId: "p-001", projectName: "Redesign do app" }),
  ),
  ...Array.from({ length: 24 }, (_, i) =>
    tarefa(`feita-${i}`, {
      status: "done",
      done: true,
      completedAt: dia(-1),
      projectId: "p-001",
      projectName: "Redesign do app",
    }),
  ),
];

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

const props = {
  membro,
  tarefas,
  projetos: [{ id: "p-001", nome: "Redesign do app", tarefas: { feitas: 24, total: 29 } }],
  atividades: [
    { id: "a-1", texto: "Ana moveu 3 tarefas para Concluída", quando: "agora", pessoaId: "u-001", quandoIso: dia(0) },
    { id: "a-2", texto: "Ana comentou em Revisar tokens do ui-kit", quando: "12 min", pessoaId: "u-001", quandoIso: dia(0) },
    { id: "a-3", texto: "Ana entrou no projeto Redesign do app", quando: "18h", pessoaId: "u-001", quandoIso: dia(-1) },
  ],
  aoVoltar: () => undefined,
};

beforeEach(() => {
  getNotes.mockReset();
  getNotes.mockResolvedValue([]);
});

describe("PersonPage", () => {
  it("mostra os cinco números da referência", async () => {
    renderTela(<PersonPage {...props} />);

    expect(screen.getByRole("heading", { name: "Ana Ribeiro" })).toBeInTheDocument();
    expect(screen.getByText("Tarefas abertas").parentElement).toHaveTextContent("9");
    expect(screen.getByText("Concluídas no mês").parentElement).toHaveTextContent("24");
    expect(screen.getByText("Horas esta semana").parentElement).toHaveTextContent("32h");
    expect(screen.getByText("No time desde").parentElement).toHaveTextContent("mar 2025");
    expect(screen.getByText("Carga atual").parentElement).toHaveTextContent("88%");

    await waitFor(() => expect(getNotes).toHaveBeenCalledWith("u-001"));
  });

  it("não inventa número que a API não manda", () => {
    const semExtras = { ...membro, desde: undefined, horasSemana: undefined, carga: undefined };
    renderTela(<PersonPage {...props} membro={semExtras} />);

    expect(screen.queryByText("Horas esta semana")).not.toBeInTheDocument();
    expect(screen.queryByText("No time desde")).not.toBeInTheDocument();
    expect(screen.queryByText("Carga de trabalho")).not.toBeInTheDocument();
  });

  it("o cartão do projeto atual leva para a tela de Projetos", async () => {
    const ver = vi.fn();
    renderTela(<PersonPage {...props} aoVerProjeto={ver} />);

    expect(screen.getByText(/24 de 29 tarefas concluídas/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Ver projeto/ }));
    expect(ver).toHaveBeenCalledWith("p-001");
  });

  it("agrupa a linha do tempo em Hoje e Ontem, mais recente primeiro", () => {
    renderTela(<PersonPage {...props} />);

    expect(screen.getByText("Hoje")).toBeInTheDocument();
    expect(screen.getByText("Ontem")).toBeInTheDocument();
    const itens = screen.getAllByText(/^Ana (moveu|comentou|entrou)/).map((n) => n.textContent);
    expect(itens[0]).toBe("Ana moveu 3 tarefas para Concluída");
    expect(itens[itens.length - 1]).toBe("Ana entrou no projeto Redesign do app");
  });

  it("sem nota de RH, o bloco diz Nenhuma", async () => {
    renderTela(<PersonPage {...props} />);
    expect(await screen.findByText("Nenhuma")).toBeInTheDocument();
  });

  it("sem permissão para as notas, o bloco explica em vez de fingir que não há", async () => {
    getNotes.mockRejectedValue(new ApiError(403, "Sem permissão"));
    renderTela(<PersonPage {...props} />);
    expect(await screen.findByText(/As notas são visíveis para quem cuida de pessoas/)).toBeInTheDocument();
  });
});
