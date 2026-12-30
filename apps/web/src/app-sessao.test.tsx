/**
 * A sessão no boot do app (#1001).
 *
 * O defeito: `authed` nascia `true`, então quem abria o app sem token via a
 * casca vazia — menu, sem dado, sem login — e só descobria que não estava
 * dentro ao clicar em "Sair". A tela de entrada tem que aparecer sozinha.
 *
 * O teste olha o portão: sem sessão guardada, o boot termina com a tela de
 * login na frente, e não com a casca do app.
 */
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TokenStore } from "./platform/token-store";

/** Só o boot: as APIs do painel não rodam quando não há sessão. */
vi.mock("./api", async (importOriginal) => {
  const real = await importOriginal<typeof import("./api")>();
  return {
    ...real,
    authApi: {
      ...real.authApi,
      tryRestoreSession: vi.fn().mockResolvedValue(null),
      login: vi.fn().mockRejectedValue(new Error("sem login no teste")),
    },
  };
});

const montarApp = async () => {
  const { default: App } = await import("./App");
  const { ToastProvider } = await import("@monitorboard/ui-kit");
  return render(
    <ToastProvider>
      <App />
    </ToastProvider>,
  );
};

beforeEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("sessão no boot (#1001)", () => {
  it("sem sessão guardada, o app abre na tela de entrada", async () => {
    expect(TokenStore.hasSession()).toBe(false);
    await montarApp();

    // O campo de e-mail do login só existe na tela de entrada.
    expect(await screen.findByLabelText("Email", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
  });

  it("com sessão guardada, o boot tenta restaurar em vez de pedir senha de novo", async () => {
    TokenStore.setTokens("access-1", "refresh-1");
    const { authApi } = await import("./api");
    await montarApp();

    expect(authApi.tryRestoreSession).toHaveBeenCalled();
  });
});
