/**
 * O "Abrir" do menu da Gestão cai na página da pessoa (#877).
 *
 * A tela de Equipe é dona de qual pessoa está aberta; o que o teste prende é
 * que ela aceita abrir já numa pessoa quando chega com `pessoaInicialId` — sem
 * isso o item do menu só trocava de tela e mostrava a lista.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { describe, expect, it, vi } from "vitest";
import { TeamPage, type MembroEquipe } from "./team-page";

const membros: MembroEquipe[] = [
  {
    id: "u-001",
    nome: "Ana Ribeiro",
    iniciais: "AR",
    cargo: "Product Designer",
    departamento: "Design",
    papel: "admin",
    email: "ana@exemplo.com",
    ultimoAcesso: "hoje",
    situacao: "ativo",
  },
  {
    id: "u-002",
    nome: "Bruno Salles",
    iniciais: "BS",
    cargo: "Engenheiro",
    departamento: "Engenharia",
    papel: "membro",
    email: "bruno@exemplo.com",
    ultimoAcesso: "ontem",
    situacao: "ativo",
  },
];

const renderTela = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe("TeamPage", () => {
  it("abre direto na pessoa quando chega com pessoaInicialId", async () => {
    // A página da pessoa busca as notas de RH; sem API o bloco mostra o erro,
    // que não interessa aqui — o alvo é o cabeçalho com o nome.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem api")));

    renderTela(<TeamPage membros={membros} pessoaInicialId="u-002" />);

    expect(await screen.findByRole("heading", { name: "Bruno Salles" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("sem pessoaInicialId, mostra a lista", () => {
    renderTela(<TeamPage membros={membros} />);
    expect(screen.queryByRole("heading", { name: "Bruno Salles" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Ana Ribeiro").length).toBeGreaterThan(0);
  });
});

/**
 * O recorte da lista: filtro por situação e papel, busca por nome, e-mail, área
 * ou cargo, e a ida e volta entre a lista e a página da pessoa.
 *
 * É o que a tela faz o tempo todo e nenhum teste exercitava — os dois de cima
 * só olham a chegada pela Gestão.
 */
const equipe: MembroEquipe[] = [
  ...membros,
  {
    id: "u-003",
    nome: "Carla Nunes",
    iniciais: "CN",
    cargo: "Engenheira de dados",
    departamento: "Dados",
    papel: "owner",
    email: "carla@exemplo.com",
    ultimoAcesso: "semana passada",
    situacao: "pendente",
  },
  {
    id: "u-004",
    nome: "Diego Prado",
    iniciais: "DP",
    cargo: "Analista",
    departamento: "Financeiro",
    papel: "membro",
    email: "diego@exemplo.com",
    ultimoAcesso: "ontem",
    situacao: "suspenso",
  },
];

function lista() {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem api")));
  renderTela(<TeamPage membros={equipe} />);
}

describe("TeamPage › o recorte da lista", () => {
  it("filtra por administradores, pendentes e suspensos", async () => {
    const usuario = userEvent.setup();
    lista();

    await usuario.click(screen.getByRole("button", { name: "Administradores" }));
    expect(screen.getAllByText("Ana Ribeiro").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Carla Nunes").length).toBeGreaterThan(0);
    expect(screen.queryByText("Bruno Salles")).not.toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Pendentes" }));
    expect(screen.getAllByText("Carla Nunes").length).toBeGreaterThan(0);
    expect(screen.queryByText("Ana Ribeiro")).not.toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Suspensos" }));
    expect(screen.getAllByText("Diego Prado").length).toBeGreaterThan(0);
    expect(screen.queryByText("Carla Nunes")).not.toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Todos" }));
    expect(screen.getAllByText("Ana Ribeiro").length).toBeGreaterThan(0);
  });

  it("busca por nome, e-mail, área e cargo", async () => {
    const usuario = userEvent.setup();
    lista();
    const campo = screen.getByPlaceholderText("nome, e-mail ou área");

    await usuario.type(campo, "carla");
    expect(screen.getAllByText("Carla Nunes").length).toBeGreaterThan(0);
    expect(screen.queryByText("Ana Ribeiro")).not.toBeInTheDocument();

    await usuario.clear(campo);
    await usuario.type(campo, "diego@exemplo.com");
    expect(screen.getAllByText("Diego Prado").length).toBeGreaterThan(0);

    await usuario.clear(campo);
    await usuario.type(campo, "financeiro");
    expect(screen.getAllByText("Diego Prado").length).toBeGreaterThan(0);

    await usuario.clear(campo);
    await usuario.type(campo, "engenheira de dados");
    expect(screen.getAllByText("Carla Nunes").length).toBeGreaterThan(0);
  });

  it("sem ninguém no filtro, mostra o vazio em vez de tabela em branco", async () => {
    const usuario = userEvent.setup();
    lista();

    await usuario.type(screen.getByPlaceholderText("nome, e-mail ou área"), "zzz");

    expect(screen.getByText("Ninguém com esse filtro")).toBeInTheDocument();
  });

  it("clicar na linha abre a pessoa, e voltar devolve a lista", async () => {
    const usuario = userEvent.setup();
    lista();

    await usuario.click(screen.getAllByText("Ana Ribeiro")[0]);
    expect(await screen.findByRole("heading", { name: "Ana Ribeiro" })).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: /Voltar/ }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Ana Ribeiro" })).not.toBeInTheDocument());
  });

  it("exportar CSV e importar pelo menu não derrubam a tela", async () => {
    const usuario = userEvent.setup();
    const aoImportar = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem api")));
    renderTela(<TeamPage membros={equipe} aoImportar={aoImportar} />);

    await usuario.click(screen.getByRole("button", { name: /Ações da equipe/ }));
    await usuario.click(await screen.findByRole("menuitem", { name: "Exportar CSV" }));
    expect(screen.getAllByText("Ana Ribeiro").length).toBeGreaterThan(0);

    await usuario.click(screen.getByRole("button", { name: /Ações da equipe/ }));
    await usuario.click(await screen.findByRole("menuitem", { name: /Importar/ }));
    expect(aoImportar).toHaveBeenCalledTimes(1);
  });
});
