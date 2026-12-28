/**
 * Renovação de sessão: quando a chamada volta 401, o `request()` pede um token
 * novo e repete. O token novo tem que ser o que a API devolveu — a API embrulha
 * a resposta em `{ success, timestamp, data }`.
 */
import { HttpResponse, http } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { API } from "@monitorboard/mocks";
import { server } from "@monitorboard/mocks/server";
import { TokenStore, authApi } from "./api";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => TokenStore.setTokens("token-velho", "refresh-token-demo"));
afterEach(() => {
  server.resetHandlers();
  TokenStore.clearTokens();
});
afterAll(() => server.close());

describe("renovação de sessão", () => {
  it("guarda o token novo que veio dentro do envelope e repete a chamada", async () => {
    let chamadas = 0;
    server.use(
      http.get(`${API}/auth/me`, () => {
        chamadas += 1;
        if (chamadas === 1) return HttpResponse.json({ message: "Sessão expirada" }, { status: 401 });
        return HttpResponse.json({
          success: true,
          timestamp: new Date().toISOString(),
          data: { name: "Ana Ribeiro", roleName: "owner" },
        });
      }),
    );

    const eu = await authApi.me();
    expect(eu.name).toBe("Ana Ribeiro");
    expect(chamadas).toBe(2);
    expect(TokenStore.getAccess()).toBe("access-token-demo");
  });
});
