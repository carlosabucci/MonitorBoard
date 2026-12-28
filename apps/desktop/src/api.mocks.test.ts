/**
 * Prova que a camada de API do app (api.ts) puxa do pacote de mocks: o
 * `BASE_URL` de desenvolvimento aponta para `http://localhost:3000/api/v1`, que
 * é exatamente o que os handlers de `packages/mocks` interceptam. Se o mock
 * sair do ar ou mudar de rota, este teste quebra.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { server } from "@monitorboard/mocks/server";
import { authApi, okrApi, projectsApi } from "./api";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("api.ts sobre os mocks", () => {
  it("authApi.me devolve o usuário demo", async () => {
    const eu = await authApi.me();
    expect(eu.name).toBe("Ana Ribeiro");
    expect(eu.roleName).toBe("owner");
  });

  it("projectsApi.list devolve os projetos de demonstração", async () => {
    const projetos = await projectsApi.list();
    expect(projetos.length).toBeGreaterThanOrEqual(6);
    expect(projetos[0].name).toBe("Expansão Sul");
  });

  it("okrApi.list devolve os OKRs de demonstração", async () => {
    const okrs = await okrApi.list();
    expect(okrs).toHaveLength(3);
    expect(okrs[0].quarter).toBe("Q4");
  });

  it("rota fora do mock vira ApiError 404 com a mensagem do envelope", async () => {
    await expect(authApi.revokeSession("s-inexistente")).rejects.toMatchObject({ status: 404 });
  });
});
