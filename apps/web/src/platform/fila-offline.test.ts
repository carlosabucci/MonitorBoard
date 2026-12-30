import { beforeEach, describe, expect, it } from "vitest";
import {
  LIMITE_FILA,
  enfileirar,
  limparFila,
  listarDescartes,
  listarFila,
  novaChave,
  sincronizarFila,
  type ItemDaFila,
  type ResultadoDoEnvio,
} from "./fila-offline";

function memoria(): Storage {
  const dados = new Map<string, string>();
  return {
    get length() {
      return dados.size;
    },
    clear: () => dados.clear(),
    getItem: (chave: string) => dados.get(chave) ?? null,
    key: (indice: number) => [...dados.keys()][indice] ?? null,
    removeItem: (chave: string) => void dados.delete(chave),
    setItem: (chave: string, valor: string) => void dados.set(chave, valor),
  } as Storage;
}

beforeEach(() => {
  Object.defineProperty(globalThis, "localStorage", {
    value: memoria(),
    configurable: true,
    writable: true,
  });
});

describe("fila de escrita", () => {
  it("guarda a operação com chave de idempotência própria", () => {
    const item = enfileirar({
      operacao: "criar",
      metodo: "POST",
      caminho: "/tasks",
      corpo: { title: "Comprar café" },
    });
    expect(item).not.toBeNull();
    expect(item?.id).toBeTruthy();
    expect(listarFila()).toHaveLength(1);
    expect(listarFila()[0].corpo).toEqual({ title: "Comprar café" });
  });

  it("mantém a ordem em que as operações foram feitas", () => {
    enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks", agora: new Date(2026, 11, 30, 10, 0) });
    enfileirar({ operacao: "mover", metodo: "PATCH", caminho: "/tasks/1", agora: new Date(2026, 11, 30, 10, 1) });
    enfileirar({ operacao: "editar", metodo: "PATCH", caminho: "/tasks/2", agora: new Date(2026, 11, 30, 10, 2) });
    expect(listarFila().map((i) => i.operacao)).toEqual(["criar", "mover", "editar"]);
  });

  it("recusa quando a fila está cheia, em vez de guardar pela metade", () => {
    for (let i = 0; i < LIMITE_FILA; i++) {
      enfileirar({ operacao: "criar", metodo: "POST", caminho: `/tasks/${i}` });
    }
    expect(enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks/extra" })).toBeNull();
    expect(listarFila()).toHaveLength(LIMITE_FILA);
  });

  it("reenvia em ordem e tira da fila o que deu certo", async () => {
    enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks", agora: new Date(2026, 11, 30, 10, 0) });
    enfileirar({ operacao: "editar", metodo: "PATCH", caminho: "/tasks/1", agora: new Date(2026, 11, 30, 10, 1) });
    const enviados: string[] = [];
    const resultado = await sincronizarFila(async (item) => {
      enviados.push(item.caminho);
      return { tipo: "ok" };
    });
    expect(enviados).toEqual(["/tasks", "/tasks/1"]);
    expect(resultado.enviadas).toBe(2);
    expect(listarFila()).toHaveLength(0);
  });

  it("conflito descarta a operação e registra o motivo — o servidor ganha", async () => {
    enfileirar({ operacao: "editar", metodo: "PATCH", caminho: "/tasks/1" });
    const resultado = await sincronizarFila(async () => ({
      tipo: "conflito",
      detalhe: "o registro mudou no servidor depois da última leitura",
    }));
    expect(resultado.descartadas).toHaveLength(1);
    expect(listarDescartes()[0].motivo).toBe("conflito");
    expect(listarFila()).toHaveLength(0);
  });

  it("para na primeira falha de rede e mantém o resto na fila", async () => {
    enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks", agora: new Date(2026, 11, 30, 10, 0) });
    enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks/2", agora: new Date(2026, 11, 30, 10, 1) });
    const resultado = await sincronizarFila(async (item): Promise<ResultadoDoEnvio> =>
      item.caminho === "/tasks" ? { tipo: "ok" } : { tipo: "offline" },
    );
    expect(resultado.enviadas).toBe(1);
    expect(resultado.parouOffline).toBe(true);
    expect(listarFila().map((i: ItemDaFila) => i.caminho)).toEqual(["/tasks/2"]);
  });

  it("uma operação inválida não trava as seguintes", async () => {
    enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks", agora: new Date(2026, 11, 30, 10, 0) });
    enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks/2", agora: new Date(2026, 11, 30, 10, 1) });
    const resultado = await sincronizarFila(async (item) =>
      item.caminho === "/tasks"
        ? { tipo: "invalida", detalhe: "título obrigatório" }
        : { tipo: "ok" },
    );
    expect(resultado.enviadas).toBe(1);
    expect(resultado.descartadas).toHaveLength(1);
    expect(listarFila()).toHaveLength(0);
  });

  it("no Sair, a fila e os descartes somem", () => {
    enfileirar({ operacao: "criar", metodo: "POST", caminho: "/tasks" });
    limparFila();
    expect(listarFila()).toHaveLength(0);
    expect(listarDescartes()).toHaveLength(0);
  });

  it("cada chave é diferente, mesmo em sequência", () => {
    const chaves = new Set(Array.from({ length: 50 }, () => novaChave()));
    expect(chaves.size).toBe(50);
  });
});
