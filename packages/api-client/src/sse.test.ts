import { describe, expect, test, vi } from "vitest";
import { abrirStreamSse, interpretarBloco, BACKOFF_MS } from "./sse";
import type { EventoDoStream } from "./sse";

/**
 * O cliente SSE do pacote (#861, ADR 0016).
 *
 * O que ele precisa acertar e o `EventSource` não daria: mandar `Authorization`,
 * distinguir 401 de queda de rede, retomar do último `id:` e não transformar
 * "ping" em atualização de tela.
 */

/** Um `Response` de SSE montado a partir de pedaços: o teste controla o corte dos frames. */
function respostaSse(pedacos: string[], status = 200): Response {
  const codificador = new TextEncoder();
  let i = 0;
  const corpo = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < pedacos.length) controller.enqueue(codificador.encode(pedacos[i++]));
      else controller.close();
    },
  });
  return new Response(corpo, { status, headers: { "Content-Type": "text/event-stream" } });
}

/**
 * Depois do primeiro `Response` do teste, a próxima tentativa fica pendurada.
 *
 * Sem isso o laço de reconexão com `esperar` instantâneo gira em falso (fetch →
 * corpo vazio → reconecta → fetch...), o teste nunca cede o event loop e o
 * worker do vitest morre. Pendurar a segunda chamada é o que uma rede de verdade
 * faz: a conexão fica de pé esperando o próximo frame.
 */
function semResposta(): Promise<Response> {
  return new Promise<Response>(() => {});
}

const frame = (id: number, tipo: string, dados: unknown) =>
  `id: ${id}\nevent: ${tipo}\ndata: ${JSON.stringify(dados)}\n\n`;

describe("interpretarBloco", () => {
  test("lê id, event e data", () => {
    expect(interpretarBloco('id: 7\nevent: tasks.changed\ndata: {"v":1}')).toEqual({
      id: "7",
      tipo: "tasks.changed",
      dados: '{"v":1}',
      retry: undefined,
    });
  });

  test("junta `data:` repetido com quebra de linha, como manda o formato", () => {
    const bloco = interpretarBloco("event: x\ndata: linha1\ndata: linha2");
    expect(bloco?.dados).toBe("linha1\nlinha2");
  });

  test("ignora comentário e campo desconhecido", () => {
    expect(interpretarBloco(": keepalive")).toBeNull();
    expect(interpretarBloco("event: x\nfoo: bar")?.tipo).toBe("x");
  });

  test("lê o `retry:` do servidor", () => {
    expect(interpretarBloco("retry: 5000")?.retry).toBe(5000);
  });
});

describe("abrirStreamSse", () => {
  test("autentica por cabeçalho e entrega os eventos", async () => {
    const eventos: EventoDoStream[] = [];
    const buscar = vi.fn().mockResolvedValueOnce(
      respostaSse([
        frame(1, "tasks.changed", { v: 1, ids: ["t1"] }),
        frame(2, "notifications.changed", { v: 1, ids: [] }),
      ]),
    ).mockImplementation(() => semResposta());

    const stream = abrirStreamSse({
      baseUrl: "https://api.exemplo/api/v1",
      obterToken: () => "token-1",
      onEvento: (e) => eventos.push(e),
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(eventos).toHaveLength(2));

    const [url, init] = buscar.mock.calls[0];
    expect(String(url)).toBe("https://api.exemplo/api/v1/events");
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: "Bearer token-1",
      Accept: "text/event-stream",
    });
    expect(eventos[0]).toMatchObject({ id: "1", tipo: "tasks.changed", dados: { v: 1, ids: ["t1"] } });

    stream.fechar();
  });

  test("ping é batida de vida, não evento de tela", async () => {
    const eventos: EventoDoStream[] = [];
    const buscar = vi.fn()
      .mockResolvedValueOnce(respostaSse([frame(1, "ping", { v: 1 }), frame(2, "tasks.changed", { v: 1 })]))
      .mockImplementation(() => semResposta());

    const stream = abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => "t",
      onEvento: (e) => eventos.push(e),
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(eventos).toHaveLength(1));
    expect(eventos[0].tipo).toBe("tasks.changed");

    stream.fechar();
  });

  test("frame cortado no meio é remontado", async () => {
    const eventos: EventoDoStream[] = [];
    const inteiro = frame(1, "tasks.changed", { v: 1 });
    const buscar = vi.fn()
      .mockResolvedValueOnce(respostaSse([inteiro.slice(0, 12), inteiro.slice(12)]))
      .mockImplementation(() => semResposta());

    const stream = abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => "t",
      onEvento: (e) => eventos.push(e),
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(eventos).toHaveLength(1));
    expect(eventos[0].id).toBe("1");

    stream.fechar();
  });

  test("reconecta com Last-Event-ID do último frame recebido", async () => {
    const buscar = vi.fn()
      .mockResolvedValueOnce(respostaSse([frame(1, "a.changed", {}), frame(2, "b.changed", {})]))
      .mockImplementation(() => semResposta());

    const stream = abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => "t",
      onEvento: () => undefined,
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(buscar.mock.calls.length).toBeGreaterThan(1));
    expect((buscar.mock.calls[1][1] as RequestInit).headers).toMatchObject({ "Last-Event-ID": "2" });

    stream.fechar();
  });

  test("401 renova o token e tenta de novo", async () => {
    const buscar = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(respostaSse([frame(1, "tasks.changed", {})]))
      .mockImplementation(() => semResposta());
    let token = "token-velho";
    const renovar = vi.fn().mockImplementation(async () => {
      token = "token-2";
      return token;
    });

    const stream = abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => token,
      renovarToken: renovar,
      onEvento: () => undefined,
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(renovar).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(buscar.mock.calls.length).toBeGreaterThan(1));
    expect((buscar.mock.calls[1][1] as RequestInit).headers).toMatchObject({
      Authorization: "Bearer token-2",
    });

    stream.fechar();
  });

  test("401 sem renovação para a conexão em vez de entrar em laço", async () => {
    const estados: string[] = [];
    const buscar = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));

    abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => "t",
      onEvento: () => undefined,
      onEstado: (e) => estados.push(e),
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(estados).toContain("parado"));
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  test("403 também para", async () => {
    const estados: string[] = [];
    const buscar = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));

    abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => "t",
      onEvento: () => undefined,
      onEstado: (e) => estados.push(e),
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(estados).toContain("parado"));
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  test("sem token não tenta conectar", async () => {
    const buscar = vi.fn();

    abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => null,
      onEvento: () => undefined,
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await new Promise((r) => setTimeout(r, 0));
    expect(buscar).not.toHaveBeenCalled();
  });

  test("queda do stream avisa reconectando e volta a conectar", async () => {
    const estados: string[] = [];
    const buscar = vi.fn()
      .mockResolvedValueOnce(respostaSse([]))
      .mockImplementation(() => semResposta());

    const stream = abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => "t",
      onEvento: () => undefined,
      onEstado: (e) => estados.push(e),
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => undefined,
    });

    await vi.waitFor(() => expect(estados).toContain("reconectando"));
    expect(estados[0]).toBe("conectado");

    stream.fechar();
    expect(estados[estados.length - 1]).toBe("parado");
  });

  test("fechar não deixa conexão pendurada", async () => {
    const buscar = vi.fn().mockImplementation(() => semResposta());

    const stream = abrirStreamSse({
      baseUrl: "https://api.exemplo",
      obterToken: () => "t",
      onEvento: () => undefined,
      buscar: buscar as unknown as typeof fetch,
      esperar: async () => new Promise((r) => setTimeout(r, 10)),
    });

    await vi.waitFor(() => expect(buscar).toHaveBeenCalled());
    stream.fechar();
    const chamadas = buscar.mock.calls.length;

    await new Promise((r) => setTimeout(r, 30));
    expect(buscar.mock.calls.length).toBe(chamadas);
  });

  test("o backoff dobra até 30 s", () => {
    expect(BACKOFF_MS[0]).toBe(1_000);
    expect(BACKOFF_MS[BACKOFF_MS.length - 1]).toBe(30_000);
  });
});
