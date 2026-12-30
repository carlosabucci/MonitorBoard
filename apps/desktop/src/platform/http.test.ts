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
