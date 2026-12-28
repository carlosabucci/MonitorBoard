import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { API, resetarMocks } from "./handlers";
import { server } from "./server";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  resetarMocks();
});
afterAll(() => server.close());

describe("handlers de mock", () => {
  it("login devolve tokens e usuário no envelope da API", async () => {
    const res = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ana@inserth.com", password: "senha" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.accessToken).toBeTruthy();
    expect(json.data.user.email).toBe("ana@inserth.com");
  });

  it("login sem senha responde 401 com mensagem de contrato", async () => {
    const res = await fetch(`${API}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ana@inserth.com" }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ message: "Email ou senha incorretos" });
  });

  it("me devolve o usuário demo", async () => {
    const json = await (await fetch(`${API}/auth/me`)).json();
    expect(json.data.initials).toBe("AR");
    expect(json.data.roleName).toBe("owner");
  });

  it("lista de tarefas vem com conteúdo e o stats bate com ela", async () => {
    const lista = await (await fetch(`${API}/tasks`)).json();
    expect(lista.data.length).toBeGreaterThanOrEqual(5);
    const resumo = await (await fetch(`${API}/tasks/stats`)).json();
    expect(resumo.data.total).toBe(lista.data.length);
  });

  it("criar tarefa aparece na leitura seguinte", async () => {
    const antes = (await (await fetch(`${API}/tasks`)).json()).data.length;
    const criada = await fetch(`${API}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Tarefa do mock" }),
    });
    expect(criada.status).toBe(201);
    const depois = (await (await fetch(`${API}/tasks`)).json()).data;
    expect(depois.length).toBe(antes + 1);
    expect(depois[0].title).toBe("Tarefa do mock");
  });

  it("rota não mapeada responde 404 no envelope, com o caminho na mensagem", async () => {
    const res = await fetch(`${API}/nao-existe`);
    expect(res.status).toBe(404);
    const json = await res.json();
    // Corpo de erro é só `{ message }`: nada de statusCode/error/path, que a
    // produção não manda (#380, item 8 do contract-divergences).
    expect(Object.keys(json)).toEqual(["message"]);
    expect(json.message).toContain("/nao-existe");
  });
});
