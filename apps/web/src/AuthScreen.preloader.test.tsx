/**
 * O preloader do login: sucesso, falha e tentativa de novo (#790).
 *
 * O caminho de falha existia e ninguém via — quando uma das dez buscas caía, a
 * tela ficava em "Preparando…" para sempre (#169). Agora ela mostra o aviso e
 * oferece "Tentar de novo", que refaz as dez. Este arquivo prende os três
 * desfechos, porque os três já aconteceram.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";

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

const { AuthSuccessPreloader } = await import("./AuthScreen");

function tudoResponde() {
  buscadores.fetchCurrentUser.mockResolvedValue({ id: "u-1", name: "Ana Ribeiro" });
  buscadores.fetchStats.mockResolvedValue({});
  buscadores.fetchMessages.mockResolvedValue([]);
  buscadores.fetchTasks.mockResolvedValue([]);
  buscadores.fetchNotifications.mockResolvedValue([]);
  buscadores.fetchTeam.mockResolvedValue([]);
  buscadores.fetchActivity.mockResolvedValue([]);
  buscadores.fetchProjects.mockResolvedValue([]);
  buscadores.fetchOKRs.mockResolvedValue([]);
  buscadores.fetchAnnouncements.mockResolvedValue([]);
}

beforeEach(() => {
  for (const fn of Object.values(buscadores)) fn.mockReset();
});

describe("AuthSuccessPreloader", () => {
  it("quando as dez buscas respondem, entrega o dado para quem chamou", async () => {
    tudoResponde();
    const pronto = vi.fn();

    render(<AuthSuccessPreloader onReady={pronto} />);

    await waitFor(() => expect(pronto).toHaveBeenCalledTimes(1));
    expect(pronto.mock.calls[0][0]).toMatchObject({ user: { id: "u-1" }, messages: [], tasks: [] });
  });

  it("busca que falha mostra o aviso em vez de ficar em Preparando…", async () => {
    tudoResponde();
    buscadores.fetchTasks.mockRejectedValue(new Error("API fora do ar"));

    render(<AuthSuccessPreloader onReady={() => undefined} />);

    expect(await screen.findByText(texto("comum.apiIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
  });

  it("Tentar de novo refaz as buscas e entrega o dado quando agora responde", async () => {
    tudoResponde();
    buscadores.fetchTasks.mockRejectedValueOnce(new Error("API fora do ar"));
    const pronto = vi.fn();

    render(<AuthSuccessPreloader onReady={pronto} />);
    await userEvent.click(await screen.findByRole("button", { name: texto("comum.tentarDeNovo") }));

    await waitFor(() => expect(pronto).toHaveBeenCalledTimes(1));
    expect(buscadores.fetchCurrentUser).toHaveBeenCalledTimes(2);
  });
});
