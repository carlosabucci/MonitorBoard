/**
 * O passo de login da tela de entrada (#790).
 *
 * A tela tem cinco desfechos e cada um já falhou de um jeito diferente: campo
 * vazio mandava requisição, e-mail sem `@` idem, credencial errada mostrava
 * texto de servidor, 2FA não trocava de etapa e o sucesso não chamava quem
 * espera os dados. Aqui os cinco ficam presos.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";

const login = vi.fn();
const buscadores = {
  fetchCurrentUser: vi.fn(),
  fetchStats: vi.fn(),
  fetchMessages: vi.fn(),
  fetchTasks: vi.fn(),
  fetchNotifications: vi.fn(),
  fetchTeam: vi.fn(),
  fetchActivity: vi.fn(),
  fetchProjects: vi.fn(),
  fetchOKRs: vi.fn(),
  fetchAnnouncements: vi.fn(),
};

vi.mock("./api", async (importOriginal) => {
  const real = await importOriginal<typeof import("./api")>();
  return {
    ...real,
    authApi: { ...real.authApi, login: (...args: unknown[]) => login(...args) },
    fetchCurrentUser: () => buscadores.fetchCurrentUser(),
    fetchStats: () => buscadores.fetchStats(),
    fetchMessages: () => buscadores.fetchMessages(),
    fetchTasks: () => buscadores.fetchTasks(),
    fetchNotifications: () => buscadores.fetchNotifications(),
    fetchTeam: () => buscadores.fetchTeam(),
    fetchActivity: () => buscadores.fetchActivity(),
    fetchProjects: () => buscadores.fetchProjects(),
    fetchOKRs: () => buscadores.fetchOKRs(),
    fetchAnnouncements: () => buscadores.fetchAnnouncements(),
  };
});

const { AuthScreen } = await import("./AuthScreen");
const { ApiError } = await import("./api");

function montar() {
  const pronto = vi.fn();
  render(<AuthScreen onLogin={pronto} dark={false} onToggleDark={() => undefined} />);
  return pronto;
}

async function preencher(email: string, senha: string) {
  await userEvent.type(screen.getByLabelText(texto("entrada.campo.email")), email);
  await userEvent.type(screen.getByLabelText(texto("entrada.campo.senha")), senha);
}

async function entrar() {
  await userEvent.click(screen.getByRole("button", { name: texto("entrada.login.entrar") }));
}

beforeEach(() => {
  login.mockReset();
  for (const fn of Object.values(buscadores)) fn.mockReset();
});

describe("AuthScreen — login", () => {
  it("campo vazio não chama a API e avisa na tela", async () => {
    montar();
    await entrar();

    expect(await screen.findByText("Preencha email e senha.")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("e-mail sem @ também para antes da API", async () => {
    montar();
    await preencher("ana.ribeiro", "segredo-123");
    await entrar();

    expect(await screen.findByText(texto("entrada.erro.emailInvalido"))).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("credencial recusada mostra a mensagem da API, não erro genérico", async () => {
    login.mockRejectedValue(new ApiError(401, "E-mail ou senha incorretos.", undefined, "http"));
    montar();
    await preencher("ana@inserth.com", "errada");
    await entrar();

    expect(await screen.findByText("E-mail ou senha incorretos.")).toBeInTheDocument();
  });

  it("resposta com requires2FA troca de etapa em vez de entrar", async () => {
    login.mockResolvedValue({ requires2FA: true, tempToken: "temp-1" });
    const pronto = montar();
    await preencher("ana@inserth.com", "segredo-123");
    await entrar();

    expect(await screen.findByText(texto("entrada.doisFatores.titulo"))).toBeInTheDocument();
    expect(pronto).not.toHaveBeenCalled();
  });

  it("login completo chama quem espera os dados do painel", async () => {
    login.mockResolvedValue({ accessToken: "a-1", refreshToken: "r-1", user: { id: "u-1" } });
    for (const fn of Object.values(buscadores)) fn.mockResolvedValue([]);
    buscadores.fetchCurrentUser.mockResolvedValue({ id: "u-1", name: "Ana Ribeiro" });
    const pronto = montar();
    await preencher("ana@inserth.com", "segredo-123");
    await entrar();

    await waitFor(() => expect(pronto).toHaveBeenCalledTimes(1), { timeout: 5000 });
    expect(pronto.mock.calls[0][0]).toMatchObject({ user: { id: "u-1" } });
  });
});
