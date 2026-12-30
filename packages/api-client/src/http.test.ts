import { afterEach, beforeEach, expect, test } from "vitest";
import { ApiError } from "./erro";
import { criarCliente, httpConfig } from "./http";

/** Fila de respostas: cada chamada de `fetch` consome a próxima. */
type Resposta = () => Promise<Response>;
let fila: Resposta[] = [];
const original = globalThis.fetch;

const resposta = (status: number, corpo?: unknown): Resposta => () =>
  Promise.resolve(
    new Response(corpo === undefined ? null : JSON.stringify(corpo), { status }),
  );

const falha = (name: string): Resposta => () => Promise.reject({ name });

const cliente = criarCliente({
  baseUrl: "/api/v1",
  obterToken: () => "token-atual",
  renovarToken: async () => "token-novo",
});

let config: typeof httpConfig;
beforeEach(() => {
  config = { ...httpConfig };
  httpConfig.esperaBaseMs = 0;
  httpConfig.repeticoes = 2;
  fila = [];
  globalThis.fetch = (() => {
    const proxima = fila.shift();
    if (!proxima) throw new Error("fetch chamado sem resposta na fila");
    return proxima();
  }) as typeof fetch;
});
afterEach(() => {
  Object.assign(httpConfig, config);
  globalThis.fetch = original;
});

test("desembrulha o envelope { data } da API", async () => {
  fila = [resposta(200, { data: { ok: true } })];
  await expect(cliente.request("GET", "/stats")).resolves.toEqual({ ok: true });
});

test("204 devolve undefined", async () => {
  fila = [resposta(204)];
  await expect(cliente.request("DELETE", "/x")).resolves.toBeUndefined();
});

test("manda o token no cabeçalho", async () => {
  let recebido: RequestInit | undefined;
  globalThis.fetch = ((_url: string, init: RequestInit) => {
    recebido = init;
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as typeof fetch;
  await cliente.request("GET", "/x");
  expect((recebido?.headers as Record<string, string>).Authorization).toBe("Bearer token-atual");
});

test("5xx em GET repete e depois entrega", async () => {
  fila = [resposta(500), resposta(200, { data: { ok: 1 } })];
  await expect(cliente.request("GET", "/x")).resolves.toEqual({ ok: 1 });
});

test("5xx em POST não repete: repetir duplicaria o efeito", async () => {
  fila = [resposta(500, { message: "caiu" })];
  await expect(cliente.request("POST", "/x", {})).rejects.toBeInstanceOf(ApiError);
  expect(fila.length).toBe(0);
});

test("rede caída não repete e vira kind offline", async () => {
  fila = [falha("TypeError")];
  const erro = await cliente.request("GET", "/x").catch((e) => e);
  expect(erro).toBeInstanceOf(ApiError);
  expect(erro.kind).toBe("offline");
});

test("timeout repete até o limite e vira kind timeout", async () => {
  fila = [falha("AbortError"), falha("AbortError"), falha("AbortError")];
  const erro = await cliente.request("GET", "/x").catch((e) => e);
  expect(erro.kind).toBe("timeout");
  expect(erro.podeRepetir).toBe(true);
});

test("401 renova o token uma vez e refaz a chamada", async () => {
  fila = [resposta(401), resposta(200, { data: { ok: 2 } })];
  await expect(cliente.request("GET", "/x")).resolves.toEqual({ ok: 2 });
});

test("resposta que não é JSON vira kind parse", async () => {
  fila = [
    () => Promise.resolve(new Response("não é json", { status: 200, headers: { "Content-Type": "text/plain" } })),
  ];
  const erro = await cliente.request("GET", "/x").catch((e) => e);
  expect(erro.kind).toBe("parse");
});

test("semRepeticao: 5xx em PATCH entrega o erro na primeira tentativa", async () => {
  // Movimento de cartão: a pessoa está vendo o cartão fora da coluna, e repetir
  // duas vezes segurava a tela num estado que o servidor não tem (#890).
  fila = [resposta(500, { message: "caiu" })];
  await expect(
    cliente.request("PATCH", "/hr/hiring/1", { stage: "offer" }, { auth: true, semRepeticao: true }),
  ).rejects.toBeInstanceOf(ApiError);
  expect(fila.length).toBe(0);
});

test("prazoMs: a chamada desiste no prazo dela, não no global", async () => {
  // Um PATCH de cartão com prazo curto não pode esperar os 10 s do padrão.
  httpConfig.timeoutMs = 10_000;
  let viuSinal = false;
  globalThis.fetch = ((_url: string, init: RequestInit) => {
    const sinal = init.signal as AbortSignal | undefined;
    viuSinal = Boolean(sinal);
    return new Promise<Response>((_ok, rejeitar) => {
      sinal?.addEventListener("abort", () =>
        rejeitar(Object.assign(new Error("abortado"), { name: "AbortError" })),
      );
    });
  }) as typeof fetch;

  const comeco = Date.now();
  await expect(
    cliente.request("PATCH", "/hr/hiring/1", { stage: "offer" }, { auth: true, semRepeticao: true, prazoMs: 40 }),
  ).rejects.toMatchObject({ kind: "timeout" });
  expect(viuSinal).toBe(true);
  expect(Date.now() - comeco).toBeLessThan(1_000);
});
