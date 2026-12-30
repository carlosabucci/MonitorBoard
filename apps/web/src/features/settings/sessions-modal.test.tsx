/**
 * Sessões ativas existia só no `PageSettings`. Estes testes prendem o que a
 * tela antiga fazia certo: carregar ao abrir, marcar a sessão atual e não
 * deixar encerrar a própria.
 */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { SessionsModal, type SessaoAtiva } from "./sessions-modal";
import { desdeQuando } from "./desde-quando";

async function abrir(ui: ReactElement) {
  const r = render(ui);
  await act(async () => {
    await new Promise((res) => setTimeout(res, 60));
  });
  return r;
}

const sessoes: SessaoAtiva[] = [
  { id: "s-1", browser: "Chrome", os: "macOS", ip: "10.0.0.1", location: "Londrina", current: true, lastUsed: new Date().toISOString() },
  { id: "s-2", browser: "Firefox", os: "Windows", ip: "10.0.0.2", location: "Curitiba", current: false, lastUsed: new Date(Date.now() - 7200_000).toISOString() },
];

describe("SessionsModal", () => {
  it("carrega as sessões ao abrir e marca a atual", async () => {
    const carregar = vi.fn().mockResolvedValue(sessoes);
    await abrir(
      <SessionsModal aberto aoFechar={() => undefined} aoCarregar={carregar} aoEncerrar={vi.fn()} aoEncerrarTodas={vi.fn()} />,
    );

    expect(await screen.findByText(/Chrome · macOS/)).toBeInTheDocument();
    expect(screen.getByText(/\(esta\)/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Encerrar" })).toHaveLength(1);
    expect(carregar).toHaveBeenCalledTimes(1);
  });

  it("encerrar uma sessão chama quem encerra e tira a linha da lista", async () => {
    const encerrar = vi.fn().mockResolvedValue(undefined);
    await abrir(
      <SessionsModal aberto aoFechar={() => undefined} aoCarregar={vi.fn().mockResolvedValue(sessoes)} aoEncerrar={encerrar} aoEncerrarTodas={vi.fn()} />,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Encerrar" }));

    await waitFor(() => expect(encerrar).toHaveBeenCalledWith("s-2"));
    await waitFor(() => expect(screen.queryByText(/Firefox/)).not.toBeInTheDocument());
  });

  it("encerrar as outras deixa só a sessão atual", async () => {
    const encerrarTodas = vi.fn().mockResolvedValue(undefined);
    await abrir(
      <SessionsModal aberto aoFechar={() => undefined} aoCarregar={vi.fn().mockResolvedValue(sessoes)} aoEncerrar={vi.fn()} aoEncerrarTodas={encerrarTodas} />,
    );

    await userEvent.click(await screen.findByRole("button", { name: "Encerrar as outras" }));

    await waitFor(() => expect(encerrarTodas).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText(/Firefox/)).not.toBeInTheDocument());
    expect(screen.getByText(/Chrome · macOS/)).toBeInTheDocument();
  });

  it("falha ao carregar aparece em vez de lista vazia silenciosa", async () => {
    await abrir(
      <SessionsModal
        aberto
        aoFechar={() => undefined}
        aoCarregar={vi.fn().mockRejectedValue(new Error("sem rede"))}
        aoEncerrar={vi.fn()}
        aoEncerrarTodas={vi.fn()}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar as sessões.");
  });

  it("desdeQuando fala em minutos, horas e dias", () => {
    const agora = new Date("2026-12-28T18:00:00Z").getTime();
    expect(desdeQuando("2026-12-28T17:59:30Z", agora)).toBe("agora");
    expect(desdeQuando("2026-12-28T17:30:00Z", agora)).toBe("há 30min");
    expect(desdeQuando("2026-12-28T15:00:00Z", agora)).toBe("há 3h");
    expect(desdeQuando("2026-12-26T18:00:00Z", agora)).toBe("há 2 dias");
  });
});
