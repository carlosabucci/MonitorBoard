/**
 * As rotas de Feedback e de preferências da camada de API (#790).
 *
 * São onze funções de uma linha cada, e é justamente por isso que ninguém olha:
 * um `PATCH` que virou `POST`, ou um id que não entra na URL, passa despercebido
 * até a tela não salvar. Aqui cada uma tem a rota conferida.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn(async (..._args: unknown[]) => ({}) as never);

vi.mock("./platform/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("./platform/http")>();
  return { ...real, request: (...args: unknown[]) => request(...args) };
});

const { feedbackApi, preferencesApi } = await import("./api");

beforeEach(() => {
  request.mockClear();
});

describe("feedbackApi", () => {
  it("checkAccess pergunta pela rota de checagem", async () => {
    await feedbackApi.checkAccess();
    expect(request).toHaveBeenCalledWith("GET", "/feedback/access/check");
  });

  it("grantAccess manda POST com o usuário no corpo", async () => {
    await feedbackApi.grantAccess("u-1");
    expect(request).toHaveBeenCalledWith("POST", "/feedback/access", { userId: "u-1" });
  });

  it("revokeAccess manda DELETE com o id na URL", async () => {
    await feedbackApi.revokeAccess("u-7");
    expect(request).toHaveBeenCalledWith("DELETE", "/feedback/access/u-7");
  });

  it("updateStatus manda PATCH com o status no corpo", async () => {
    await feedbackApi.updateStatus("f-1", "resolved");
    expect(request).toHaveBeenCalledWith("PATCH", "/feedback/f-1/status", { status: "resolved" });
  });

  it("delete manda DELETE com o id na URL", async () => {
    await feedbackApi.delete("f-9");
    expect(request).toHaveBeenCalledWith("DELETE", "/feedback/f-9");
  });

  it("list, getUsers e getAccessList batem nas três rotas de leitura", async () => {
    await feedbackApi.list();
    await feedbackApi.getUsers();
    await feedbackApi.getAccessList();

    expect(request.mock.calls.map((c) => c[1])).toEqual(["/feedback", "/feedback/access/users", "/feedback/access"]);
  });
});

describe("preferencesApi", () => {
  it("get lê as preferências da conta", async () => {
    await preferencesApi.get();
    expect(request).toHaveBeenCalledWith("GET", "/users/me/preferences");
  });

  it("update manda só o que mudou, por PATCH", async () => {
    await preferencesApi.update({ dark: true });
    expect(request).toHaveBeenCalledWith("PATCH", "/users/me/preferences", { dark: true });
  });
});
