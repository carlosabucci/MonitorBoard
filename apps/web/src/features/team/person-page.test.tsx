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

const { getNotes, createNote, listarComentarios, comentar } = vi.hoisted(() => ({
  getNotes: vi.fn(),
  createNote: vi.fn(),
  listarComentarios: vi.fn(),
  comentar: vi.fn(),
}));
// O `ApiError` é a classe real: o teste tem que rejeitar com o mesmo tipo que a
// tela usa para decidir permissão, não com um `Error` genérico.
vi.mock("../../api", async (original) => ({
  ...(await original<typeof import("../../api")>()),
  hrApi: { getNotes, createNote },
  comentariosApi: { listar: listarComentarios, comentar },
}));

import { PersonPage } from "./person-page";

// Os comentários são carregados ao abrir a página: sem uma lista padrão, os
// testes que não falam de comentário receberiam `undefined` e a página cairia.
listarComentarios.mockResolvedValue([]);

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

/**
 * Um instante que cai no mês corrente **em qualquer dia do mês**.
 *
 * `dia(-1)` não serve para as tarefas concluídas: no dia 1º, ontem é o mês
 * passado e a tela conta zero — o teste reprovava todo dia 1º à meia-noite.
 */
const dentroDoMes = () => {
  const d = new Date(agora);
  d.setDate(Math.max(1, agora.getDate() - 1));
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
      completedAt: dentroDoMes(),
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
  createNote.mockReset();
  createNote.mockResolvedValue({ id: "n-1", subjectId: "u-001", title: "1:1", body: "Pediu troca", private: true, createdAt: "" });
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

  it("o menu do bloco de notas abre o formulário e grava a nota", async () => {
    renderTela(<PersonPage {...props} />);
    // O menu só existe depois que as notas carregam: é a prova da permissão.
    const abrir = await screen.findByRole("button", { name: "Ações da seção — Notas" });
    await userEvent.click(abrir);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Adicionar nota" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Título"), "1:1 de dezembro");
    await userEvent.type(screen.getByLabelText("Nota"), "Pediu para trocar de time.");
    await userEvent.click(screen.getByRole("button", { name: "Salvar nota" }));

    await waitFor(() =>
      expect(createNote).toHaveBeenCalledWith("u-001", "1:1 de dezembro", "Pediu para trocar de time."),
    );
    // A nota nova entra na tela sem recarregar: o bloco busca as notas de novo.
    await waitFor(() => expect(getNotes).toHaveBeenCalledTimes(2));
  });

  it("o bloco de notas não oferece menu quando a leitura está restrita", async () => {
    getNotes.mockRejectedValue(new ApiError(403, "Sem permissão"));
    renderTela(<PersonPage {...props} />);

    await screen.findByText(/As notas são visíveis para quem cuida de pessoas/);
    expect(screen.queryByRole("button", { name: "Ações da seção — Notas" })).not.toBeInTheDocument();
  });

  it("o bloco de contato copia o e-mail pelo menu", async () => {
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    renderTela(<PersonPage {...props} />);

    await userEvent.click(await screen.findByRole("button", { name: "Ações da seção — Informações de contato" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Copiar e-mail" }));

    expect(escrever).toHaveBeenCalledWith("ana@inserth.com");
  });

  it("só quem gerencia a equipe vê o menu de editar função", async () => {
    const { unmount } = renderTela(<PersonPage {...props} />);
    await waitFor(() => expect(getNotes).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: "Ações da seção — Função" })).not.toBeInTheDocument();
    unmount();

    renderTela(<PersonPage {...props} podeEditarFuncao />);
    const abrir = await screen.findByRole("button", { name: "Ações da seção — Função" });
    await userEvent.click(abrir);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Editar função" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Departamento")).toHaveValue("Design");
  });
});

/**
 * Comentários da linha do tempo (#918).
 *
 * A caixa é a da referência (`detalhe.html`): escreve, comenta, e o comentário
 * entra na lista sem recarregar a página. O que os testes prendem: não dá para
 * mandar vazio, o texto vai sem espaços nas pontas e o erro fica na tela.
 */
describe("PersonPage · comentários (#918)", () => {
  beforeEach(() => {
    getNotes.mockResolvedValue([]);
    listarComentarios.mockResolvedValue([]);
    comentar.mockReset();
  });

  const montarComentarios = () =>
    render(
      <ToastProvider>
        <PersonPage membro={membro} tarefas={[]} aoVoltar={() => {}} />
      </ToastProvider>,
    );

  it("o botão só habilita com texto, e o comentário entra na lista", async () => {
    comentar.mockResolvedValue({
      id: "c-1",
      body: "Combinado para segunda.",
      createdAt: new Date().toISOString(),
      author: { id: "u-002", name: "Bruno Lima", initials: "BL", avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)" },
    });
    montarComentarios();

    const campo = await screen.findByLabelText("Comentário");
    const botao = screen.getByRole("button", { name: "Comentar" });
    expect(botao).toBeDisabled();

    await userEvent.type(campo, "  Combinado para segunda.  ");
    expect(botao).toBeEnabled();
    await userEvent.click(botao);

    // Sem espaços nas pontas, como a API grava.
    await waitFor(() => expect(comentar).toHaveBeenCalledWith("u-001", "Combinado para segunda."));
    expect(await screen.findByText("Combinado para segunda.")).toBeInTheDocument();
    expect(campo).toHaveValue("");
  });

  it("os comentários que vêm da API aparecem com o autor", async () => {
    listarComentarios.mockResolvedValue([
      {
        id: "c-9",
        body: "Falamos no 1:1.",
        createdAt: new Date().toISOString(),
        author: { id: "u-002", name: "Bruno Lima", initials: "BL", avatarGradient: "linear-gradient(135deg,#6d5efc,#b18cff)" },
      },
    ]);
    montarComentarios();

    expect(await screen.findByText("Falamos no 1:1.")).toBeInTheDocument();
    expect(screen.getByText("Bruno Lima")).toBeInTheDocument();
  });

  it("quando o envio falha, o erro fica na tela e o texto não se perde", async () => {
    comentar.mockRejectedValue(new Error("sem rede"));
    montarComentarios();

    const campo = await screen.findByLabelText("Comentário");
    await userEvent.type(campo, "Vamos revisar");
    await userEvent.click(screen.getByRole("button", { name: "Comentar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível comentar agora.");
    expect(campo).toHaveValue("Vamos revisar");
  });
});

/**
 * O e-mail como link, com o ícone de copiar ao lado (#41, página da pessoa).
 *
 * A referência (`detalhe.html`) mostra o endereço em link e um botão de copiar
 * colado nele; o app tinha só o texto dentro de uma linha de contato, e copiar
 * morava escondido no menu do bloco.
 */
describe("PersonPage — e-mail de contato", () => {
  it("o endereço é link de mailto e tem botão de copiar ao lado", async () => {
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    renderTela(<PersonPage {...props} />);

    const link = await screen.findByRole("link", { name: "ana@inserth.com" });
    expect(link).toHaveAttribute("href", "mailto:ana@inserth.com");

    await userEvent.click(screen.getByRole("button", { name: "Copiar e-mail" }));

    await waitFor(() => expect(escrever).toHaveBeenCalledWith("ana@inserth.com"));
  });
});
