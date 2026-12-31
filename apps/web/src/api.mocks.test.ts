/**
 * Testes da camada de API do app (api.ts) rodando sobre o pacote de mocks.
 *
 * O `BASE_URL` de desenvolvimento aponta para `http://localhost:3000/api/v1`,
 * que é exatamente o que os handlers de `packages/mocks` interceptam — então o
 * teste exercita o `request()` de verdade (headers, envelope, erro), não uma
 * função isolada.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { server } from "@monitorboard/mocks/server";
import {
  TokenStore,
  authApi,
  calendarApi,
  financeApi,
  invitesApi,
  messagesApi,
  okrApi,
  projectsApi,
} from "./api";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => TokenStore.setTokens("access-token-demo", "refresh-token-demo"));
afterEach(() => {
  server.resetHandlers();
  TokenStore.clearTokens();
});
afterAll(() => server.close());

describe("api.ts sobre os mocks", () => {
  it("authApi.me devolve o usuário demo", async () => {
    const eu = await authApi.me();
    expect(eu.name).toBe("Ana Ribeiro");
    expect(eu.roleName).toBe("owner");
  });

  it("login guarda os tokens da sessão", async () => {
    TokenStore.clearTokens();
    await authApi.login({ email: "ana@inserth.com", password: "senha" } as never);
    expect(TokenStore.getAccess()).toBe("access-token-demo");
    expect(TokenStore.getRefresh()).toBe("refresh-token-demo");
  });

  it("logout limpa os tokens", async () => {
    await authApi.logout();
    expect(TokenStore.isLoggedIn()).toBe(false);
  });

  it("changePassword devolve a mensagem da API", async () => {
    await expect(
      authApi.changePassword({ currentPassword: "a", newPassword: "b" } as never),
    ).resolves.toMatchObject({ message: "Senha alterada" });
  });

  it("caixa de entrada e contador de não lidas", async () => {
    const inbox = await messagesApi.getInbox();
    expect(inbox.length).toBeGreaterThanOrEqual(3);
    expect(inbox[0].sender.name).toBeTruthy();
    await expect(messagesApi.getUnreadCount()).resolves.toMatchObject({ count: expect.any(Number) });
  });

  it("agenda devolve os eventos de demonstração", async () => {
    const eventos = await calendarApi.getAll();
    expect(eventos.length).toBeGreaterThanOrEqual(2);
    expect(eventos[0].type).toBe("meeting");
  });

  it("financeiro devolve KPIs e categorias", async () => {
    const visao = await financeApi.getOverview();
    expect(visao.kpis.mrr).toBeGreaterThan(0);
    expect(visao.byCategory.length).toBeGreaterThan(0);
  });

  it("projetos e OKRs de demonstração", async () => {
    const projetos = await projectsApi.list();
    expect(projetos.length).toBeGreaterThanOrEqual(6);
    expect(projetos[0].name).toBe("Redesign do app");
    const okrs = await okrApi.list();
    expect(okrs).toHaveLength(3);
    expect(okrs[0].quarter).toBe("Q4");
  });

  it("convites devolve as estatísticas", async () => {
    await expect(invitesApi.stats()).resolves.toMatchObject({ total: 12, active: 4, used: 7 });
  });

  it("revogar sessão específica é rota coberta (o pacote cobre os 59 endpoints do api.ts)", async () => {
    await expect(authApi.revokeSession("s-001")).resolves.toMatchObject({ message: "Sessão encerrada" });
  });
});
