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

const json = { headers: { "Content-Type": "application/json" } };
const ler = async (url: string) => (await (await fetch(url)).json()).data;

describe("handlers do Financeiro, das preferências e do Feedback", () => {
  it("saúde financeira conta os mesmos números do overview", async () => {
    const saude = await ler(`${API}/finances/health`);
    const overview = await ler(`${API}/finances/overview`);
    const folha = await ler(`${API}/finances/payroll`);
    expect(saude.revenue).toBe(overview.kpis.mrr);
    expect(saude.expenses).toBe(overview.kpis.expenses);
    expect(saude.headcount).toBe(folha.members.length);
  });

  it("folha soma o custo do time inteiro", async () => {
    const folha = await ler(`${API}/finances/payroll`);
    const soma = folha.members.reduce((total: number, m: { totalCost: number }) => total + m.totalCost, 0);
    expect(folha.summary.totalPayroll).toBe(soma);
    expect(folha.summary.headcount).toBe(folha.members.length);
  });

  it("lançamento criado entra na lista e o DELETE tira", async () => {
    const antes = await ler(`${API}/finances/transactions`);
    const criado = await fetch(`${API}/finances/transactions`, {
      method: "POST",
      ...json,
      body: JSON.stringify({ type: "expense", category: "Infra", description: "Assinatura Sentry", amount: 320 }),
    });
    expect(criado.status).toBe(201);
    const novo = (await criado.json()).data;
    expect(novo.amount).toBe(-320);

    const depois = await ler(`${API}/finances/transactions`);
    expect(depois.total).toBe(antes.total + 1);
    expect(depois.data[0].description).toBe("Assinatura Sentry");

    const apagado = await fetch(`${API}/finances/transactions/${novo.id}`, { method: "DELETE" });
    expect(apagado.status).toBe(200);
    expect((await ler(`${API}/finances/transactions`)).total).toBe(antes.total);
  });

  it("lançamento sem descrição responde 400", async () => {
    const res = await fetch(`${API}/finances/transactions`, {
      method: "POST",
      ...json,
      body: JSON.stringify({ type: "expense", amount: 10 }),
    });
    expect(res.status).toBe(400);
  });

  it("preferências nascem vazias e o PATCH fica gravado", async () => {
    expect((await ler(`${API}/users/me/preferences`)).preferences).toEqual({});
    await fetch(`${API}/users/me/preferences`, {
      method: "PATCH",
      ...json,
      body: JSON.stringify({ dark: true, lang: "en" }),
    });
    const salvo = await ler(`${API}/users/me/preferences`);
    expect(salvo.preferences).toMatchObject({ dark: true, lang: "en" });
  });

  it("mudar o status do relato grava e resolve com data", async () => {
    const patch = await fetch(`${API}/feedback/fb-001/status`, {
      method: "PATCH",
      ...json,
      body: JSON.stringify({ status: "resolved" }),
    });
    const relato = (await patch.json()).data;
    expect(relato.status).toBe("resolved");
    expect(relato.resolvedAt).toBeTruthy();
    const lista = await ler(`${API}/feedback`);
    expect(lista.find((r: { id: string }) => r.id === "fb-001").status).toBe("resolved");
  });

  it("relato inexistente responde 404", async () => {
    const res = await fetch(`${API}/feedback/fb-999/status`, {
      method: "PATCH",
      ...json,
      body: JSON.stringify({ status: "resolved" }),
    });
    expect(res.status).toBe(404);
  });

  it("acesso ao Feedback: dá, aparece com hasAccess e sai", async () => {
    const antes = await ler(`${API}/feedback/access/users`);
    expect(antes.find((u: { id: string }) => u.id === "u-002").hasAccess).toBe(false);

    const criado = await fetch(`${API}/feedback/access`, {
      method: "POST",
      ...json,
      body: JSON.stringify({ userId: "u-002" }),
    });
    expect(criado.status).toBe(201);

    const depois = await ler(`${API}/feedback/access/users`);
    expect(depois.find((u: { id: string }) => u.id === "u-002").hasAccess).toBe(true);
    expect((await ler(`${API}/feedback/access`)).length).toBe(3);

    const removido = await fetch(`${API}/feedback/access/u-002`, { method: "DELETE" });
    expect(removido.status).toBe(200);
    expect((await ler(`${API}/feedback/access`)).length).toBe(2);
  });

  it("quem já tem acesso não entra duas vezes", async () => {
    const res = await fetch(`${API}/feedback/access`, {
      method: "POST",
      ...json,
      body: JSON.stringify({ userId: "u-003" }),
    });
    expect(res.status).toBe(400);
  });

  it("kudos do Pulse: cria com quem dá e quem recebe", async () => {
    const res = await fetch(`${API}/hr/kudos`, {
      method: "POST",
      ...json,
      body: JSON.stringify({ toId: "u-002", message: "Segurou o plantão sozinho na virada." }),
    });
    expect(res.status).toBe(201);
    const kudos = (await res.json()).data;
    expect(kudos.receiver.id).toBe("u-002");
    expect(kudos.giver.name).toBe("Ana Ribeiro");
    expect(kudos.message).toContain("plantão");
  });

  it("kudos sem mensagem responde 400", async () => {
    const res = await fetch(`${API}/hr/kudos`, {
      method: "POST",
      ...json,
      body: JSON.stringify({ toId: "u-002" }),
    });
    expect(res.status).toBe(400);
  });
});
