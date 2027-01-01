import { beforeEach, describe, expect, test, vi } from "vitest";

/**
 * A ponte do app com o canal de eventos (#861, ADR 0016).
 *
 * O pacote sabe falar SSE; aqui mora o que ele não pode saber: a base da API
 * neste ambiente, o token da sessão e a renovação. E a autenticação vai por
 * cabeçalho — o token não aparece na URL.
 */
const abrirStreamSse = vi.fn();

// Só o canal é dublado: `http.ts` também importa `criarCliente` e `ApiError`
// deste pacote, e um mock parcial os apagaria.
vi.mock("@monitorboard/api-client", async (importarOriginal) => {
  const real = await importarOriginal<typeof import("@monitorboard/api-client")>();
  return {
    ...real,
    abrirStreamSse: (...args: unknown[]) => abrirStreamSse(...args),
  };
});

async function importar() {
  vi.resetModules();
  const { TokenStore } = await import("./token-store");
  const { abrirEventos } = await import("./eventos");
  return { TokenStore, abrirEventos };
}

beforeEach(() => {
  abrirStreamSse.mockReset();
  abrirStreamSse.mockReturnValue({ fechar: vi.fn() });
  localStorage.clear();
});

describe("abrirEventos", () => {
  test("usa a base da API e manda o token por cabeçalho", async () => {
    const { TokenStore, abrirEventos } = await importar();
    TokenStore.setTokens("acesso-1", "renova-1");

    abrirEventos({ onEvento: vi.fn() });

    const opcoes = abrirStreamSse.mock.calls[0][0];
    expect(String(opcoes.baseUrl)).toContain("/api/v1");
    expect(opcoes.obterToken()).toBe("acesso-1");
    expect(String(opcoes.baseUrl)).not.toContain("acesso-1");
  });

  test("passa a renovação de token para a conexão", async () => {
    const { abrirEventos } = await importar();

    abrirEventos({ onEvento: vi.fn() });

    expect(typeof abrirStreamSse.mock.calls[0][0].renovarToken).toBe("function");
  });

  test("na demonstração não abre conexão: o mock não tem `/events`", async () => {
    vi.stubEnv("VITE_MOCKS", "1");
    try {
      const { abrirEventos } = await importar();
      const onEstado = vi.fn();

      const stream = abrirEventos({ onEvento: vi.fn(), onEstado });

      expect(abrirStreamSse).not.toHaveBeenCalled();
      expect(onEstado).toHaveBeenCalledWith("parado");
      expect(() => stream.fechar()).not.toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  test("repassa evento e estado para quem chamou", async () => {
    const { abrirEventos } = await importar();
    const onEvento = vi.fn();
    const onEstado = vi.fn();

    abrirEventos({ onEvento, onEstado });

    const opcoes = abrirStreamSse.mock.calls[0][0];
    expect(opcoes.onEvento).toBe(onEvento);
    expect(opcoes.onEstado).toBe(onEstado);
  });
});
