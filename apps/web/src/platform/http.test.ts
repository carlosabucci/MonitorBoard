/**
 * A renovação do access token, do lado do app.
 *
 * O pacote `api-client` sabe pedir a renovação; aqui mora o que ele não pode
 * saber: onde o token está guardado e como a API embrulha a resposta. Os quatro
 * desfechos são testados porque todos já quebraram em algum momento: sem
 * refresh guardado, refresh recusado, resposta sem token e resposta boa.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { TokenStore } from "./token-store";

const fetchMock = vi.fn();

async function importar() {
  vi.resetModules();
  return await import("./http");
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("renovarToken", () => {
  test("sem refresh guardado, não chama a API e falha", async () => {
    const { renovarToken } = await importar();
    await expect(renovarToken()).rejects.toThrow("Sem refresh token");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("lê o token de dentro do envelope `data` e guarda", async () => {
    TokenStore.setRefresh("renova-1");
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, timestamp: "2026-12-30T12:00:00Z", data: { accessToken: "acesso-2" } }),
    });

    const { renovarToken } = await importar();
    await expect(renovarToken()).resolves.toBe("acesso-2");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/auth/refresh");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ refreshToken: "renova-1" });
    expect(TokenStore.getAccess()).toBe("acesso-2");
  });

  test("resposta sem envelope também serve", async () => {
    TokenStore.setRefresh("renova-1");
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ accessToken: "acesso-3" }) });

    const { renovarToken } = await importar();
    await expect(renovarToken()).resolves.toBe("acesso-3");
    expect(TokenStore.getAccess()).toBe("acesso-3");
  });

  test("refresh recusado limpa a sessão e falha", async () => {
    TokenStore.setTokens("acesso-velho", "renova-velho");
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });

    const { renovarToken } = await importar();
    await expect(renovarToken()).rejects.toThrow("Sessão expirada");
    expect(TokenStore.getAccess()).toBeNull();
    expect(TokenStore.getRefresh()).toBeNull();
  });

  test("resposta ok sem accessToken limpa a sessão em vez de guardar vazio", async () => {
    TokenStore.setTokens("acesso-velho", "renova-1");
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true, data: {} }) });

    const { renovarToken } = await importar();
    await expect(renovarToken()).rejects.toThrow("Sessão expirada");
    expect(TokenStore.getAccess()).toBeNull();
  });
});

/**
 * A porta de saída do app (#169). A falha forçada existe para o estado de erro
 * de cada tela poder ser visto em desenvolvimento — e o que importa é que ela
 * falhe **antes** de sair para a rede, senão quem responde é o dado de
 * demonstração e a tela de erro nunca aparece.
 */
describe("request com falha forçada", () => {
  const CHAVE = "inserth:falha-forcada";

  async function comFalha(tipo: string) {
    localStorage.setItem(CHAVE, tipo);
    vi.stubEnv("DEV", true);
    return await importar();
  }

  test("offline falha sem tocar na rede", async () => {
    const { request } = await comFalha("offline");
    await expect(request("GET", "/tarefas")).rejects.toThrow("Sem conexão com a internet.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("timeout tem mensagem própria", async () => {
    const { request } = await comFalha("timeout");
    await expect(request("GET", "/tarefas")).rejects.toThrow("A API demorou demais para responder.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("parse avisa que a resposta veio em formato inesperado", async () => {
    const { request } = await comFalha("parse");
    await expect(request("GET", "/tarefas")).rejects.toThrow("Resposta inesperada do servidor.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("500 vira erro de servidor indisponível", async () => {
    const { request } = await comFalha("500");
    await expect(request("GET", "/tarefas")).rejects.toThrow(/Servidor indisponível/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("login e health ficam de fora: sem eles o app nem chega na tela", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: { ok: true } }) });
    const { request } = await comFalha("offline");

    await expect(request("POST", "/auth/login", { email: "a@b.c" })).resolves.toBeDefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/auth/login");
  });

  test("sem falha forçada, a chamada sai normalmente", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: [{ id: "t1" }] }) });
    const { request } = await importar();

    await expect(request("GET", "/tarefas")).resolves.toEqual([{ id: "t1" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("/tarefas");
  });

  test("em produção a falha forçada não vale nada", async () => {
    localStorage.setItem(CHAVE, "offline");
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_MOCKS", "");
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data: [] }) });

    const { request } = await importar();
    await expect(request("GET", "/tarefas")).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
