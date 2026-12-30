import { afterEach, beforeEach, expect, test } from "vitest";
import { ApiError } from "./erro";
import { criarCliente, httpConfig } from "./http";
import { caminhoLegivel, type Validador } from "./validacao";

/** Validador de mentira: só confere se o campo `id` é string, sem depender de Zod. */
const validadorDeId: Validador<{ id: string }> = {
  safeParse(valor) {
    const objeto = valor as { id?: unknown };
    if (typeof objeto?.id === "string") return { success: true, data: { id: objeto.id } };
    return { success: false, error: { issues: [{ path: ["id"], message: "Expected string" }] } };
  },
};

const original = globalThis.fetch;
const cliente = criarCliente({
  baseUrl: "/api/v1",
  obterToken: () => "token",
  renovarToken: async () => "token-novo",
});

function responder(corpo: unknown) {
  globalThis.fetch = (() => Promise.resolve(new Response(JSON.stringify(corpo), { status: 200 }))) as typeof fetch;
}

beforeEach(() => {
  httpConfig.esperaBaseMs = 0;
  httpConfig.repeticoes = 0;
});

afterEach(() => {
  globalThis.fetch = original;
});

test("sem esquema, a resposta passa como sempre passou", async () => {
  responder({ id: 42 });
  await expect(cliente.request("GET", "/x")).resolves.toEqual({ id: 42 });
});

test("com esquema válido, devolve o dado validado", async () => {
  responder({ id: "t1" });
  await expect(cliente.request("GET", "/x", undefined, { esquema: validadorDeId })).resolves.toEqual({ id: "t1" });
});

test("resposta fora do contrato vira ApiError de contrato, com o campo", async () => {
  responder({ id: 42 });

  const erro = await cliente.request("GET", "/x", undefined, { esquema: validadorDeId }).catch((e) => e);

  expect(erro).toBeInstanceOf(ApiError);
  expect(erro.kind).toBe("contrato");
  expect(erro.message).toContain("id: Expected string");
  expect(erro.podeRepetir).toBe(false);
});

test("o envelope `data` é desembrulhado antes de validar", async () => {
  responder({ data: { id: "t1" } });
  await expect(cliente.request("GET", "/x", undefined, { esquema: validadorDeId })).resolves.toEqual({ id: "t1" });
});

test("caminho do problema fica legível", () => {
  expect(caminhoLegivel([])).toBe("(raiz)");
  expect(caminhoLegivel(["tarefas", 0, "title"])).toBe("tarefas[0].title");
});
