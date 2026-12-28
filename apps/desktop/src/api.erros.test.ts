/**
 * Falha de rede na camada de API (#169).
 *
 * A tela só pode escolher a mensagem certa se a camada de API disser o que
 * aconteceu. Estes testes fixam a taxonomia (`offline`, `timeout`, `http`,
 * `parse`), o prazo por tentativa e a política de repetição: só timeout e 5xx,
 * no máximo duas vezes, e nunca em POST.
 */
import { HttpResponse, http } from "msw";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { API } from "@monitorboard/mocks";
import { server } from "@monitorboard/mocks/server";
import { ApiError, TokenStore, authApi, classificarErro, httpConfig } from "./api";

const configOriginal = { ...httpConfig };

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

beforeEach(() => {
  TokenStore.setTokens("access-token-demo", "refresh-token-demo");
  httpConfig.timeoutMs = 200;
  httpConfig.esperaBaseMs = 0;
});

afterEach(() => {
  server.resetHandlers();
  TokenStore.clearTokens();
  Object.assign(httpConfig, configOriginal);
});

afterAll(() => server.close());

const envelope = (data: unknown) => HttpResponse.json({ success: true, timestamp: new Date().toISOString(), data });

describe("falha de rede em api.ts", () => {
  it("rede fora vira erro `offline`, e não repete", async () => {
    let chamadas = 0;
    server.use(http.get(`${API}/auth/me`, () => { chamadas += 1; return HttpResponse.error(); }));

    const erro = (await authApi.me().catch((e) => e)) as ApiError;

    expect(erro).toBeInstanceOf(ApiError);
    expect(erro.kind).toBe("offline");
    expect(erro.status).toBe(0);
    expect(erro.userMessage).toContain("Sem conexão");
    expect(erro.podeRepetir).toBe(false);
    expect(chamadas).toBe(1);
  });

  it("resposta que não vem vira `timeout`, com mensagem própria e repetição", async () => {
    httpConfig.timeoutMs = 30;
    let chamadas = 0;
    server.use(http.get(`${API}/auth/me`, async () => {
      chamadas += 1;
      await new Promise((r) => setTimeout(r, 120));
      return envelope({ name: "Ana Ribeiro" });
    }));

    const erro = (await authApi.me().catch((e) => e)) as ApiError;

    expect(erro.kind).toBe("timeout");
    expect(erro.userMessage).toContain("demorou demais");
    expect(erro.userMessage).not.toBe("Erro na requisição");
    expect(erro.podeRepetir).toBe(true);
    expect(chamadas).toBe(3); // 1 tentativa + 2 repetições
  });

  it("500 em GET repete duas vezes e desiste com `http`", async () => {
    let chamadas = 0;
    server.use(http.get(`${API}/auth/me`, () => {
      chamadas += 1;
      return HttpResponse.json({ message: "Erro interno" }, { status: 500 });
    }));

    const erro = (await authApi.me().catch((e) => e)) as ApiError;

    expect(chamadas).toBe(3);
    expect(erro.kind).toBe("http");
    expect(erro.status).toBe(500);
  });

  it("500 em POST não repete — repetir POST pode duplicar o efeito", async () => {
    let chamadas = 0;
    server.use(http.post(`${API}/auth/login`, () => {
      chamadas += 1;
      return HttpResponse.json({ message: "Erro interno" }, { status: 500 });
    }));

    const erro = (await authApi.login({ email: "ana@inserth.com", password: "senha" } as never).catch((e) => e)) as ApiError;

    expect(chamadas).toBe(1);
    expect(erro.kind).toBe("http");
    expect(erro.status).toBe(500);
  });

  it("5xx passageiro: a repetição resolve e a chamada volta normal", async () => {
    let chamadas = 0;
    server.use(http.get(`${API}/auth/me`, () => {
      chamadas += 1;
      if (chamadas === 1) return HttpResponse.json({ message: "Bad gateway" }, { status: 502 });
      return envelope({ name: "Ana Ribeiro" });
    }));

    await expect(authApi.me()).resolves.toMatchObject({ name: "Ana Ribeiro" });
    expect(chamadas).toBe(2);
  });

  it("200 com corpo que não é JSON vira `parse`", async () => {
    server.use(http.get(`${API}/auth/me`, () =>
      new HttpResponse("<html>gateway</html>", { status: 200, headers: { "Content-Type": "text/html" } })));

    const erro = (await authApi.me().catch((e) => e)) as ApiError;

    expect(erro.kind).toBe("parse");
    expect(erro.userMessage).toContain("Resposta inesperada");
  });

  it("4xx não repete e mantém a mensagem que a API mandou", async () => {
    let chamadas = 0;
    server.use(http.patch(`${API}/auth/change-password`, () => {
      chamadas += 1;
      return HttpResponse.json(
        { message: "Senha atual incorreta", errors: [{ field: "currentPassword", message: "Senha atual incorreta" }] },
        { status: 400 },
      );
    }));

    const erro = (await authApi.changePassword({ currentPassword: "a", newPassword: "b" } as never).catch((e) => e)) as ApiError;

    expect(chamadas).toBe(1);
    expect(erro.kind).toBe("http");
    expect(erro.status).toBe(400);
    expect(erro.userMessage).toBe("Senha atual incorreta");
  });

  it("API lenta, mas dentro do prazo, não vira erro", async () => {
    httpConfig.timeoutMs = 500;
    server.use(http.get(`${API}/auth/me`, async () => {
      await new Promise((r) => setTimeout(r, 80));
      return envelope({ name: "Ana Ribeiro" });
    }));

    await expect(authApi.me()).resolves.toMatchObject({ name: "Ana Ribeiro" });
  });

  it("classificarErro normaliza o que não é ApiError e preserva o que é", () => {
    const normalizado = classificarErro(new Error("boom"));
    expect(normalizado).toBeInstanceOf(ApiError);
    expect(normalizado.status).toBe(0);

    const original = new ApiError(500, "x");
    expect(classificarErro(original)).toBe(original);
  });
});
