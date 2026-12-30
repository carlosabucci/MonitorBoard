import { beforeEach, describe, expect, it } from "vitest";
import {
  guardarLeitura,
  horaDoCache,
  lerCache,
  limparCache,
} from "./cache-offline";

/** `localStorage` de mentira: o ambiente de teste não precisa de navegador. */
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

describe("cache de leitura", () => {
  it("devolve o último dado com a hora em que ele chegou", () => {
    guardarLeitura("/tasks", [{ id: "1" }], new Date("2026-12-30T18:07:00Z"));
    const guardado = lerCache<{ id: string }[]>("/tasks");
    expect(guardado?.dados).toEqual([{ id: "1" }]);
    expect(guardado?.em).toBe("2026-12-30T18:07:00.000Z");
  });

  it("não devolve nada quando nunca houve leitura", () => {
    expect(lerCache("/projects")).toBeNull();
  });

  it("sobrescreve a leitura anterior da mesma chave", () => {
    guardarLeitura("/tasks", [1], new Date("2026-12-30T18:00:00Z"));
    guardarLeitura("/tasks", [2], new Date("2026-12-30T18:05:00Z"));
    expect(lerCache<number[]>("/tasks")?.dados).toEqual([2]);
  });

  it("ignora resposta grande demais em vez de estourar a cota", () => {
    const enorme = "x".repeat(300 * 1024);
    guardarLeitura("/relatorios", enorme);
    expect(lerCache("/relatorios")).toBeNull();
  });

  it("descarta a chave mais antiga quando passa do limite de chaves", () => {
    for (let i = 0; i < 30; i++) {
      guardarLeitura(`/tela-${i}`, i, new Date(2026, 11, 30, 18, i));
    }
    // As primeiras caíram; as últimas ficaram.
    expect(lerCache("/tela-0")).toBeNull();
    expect(lerCache("/tela-29")?.dados).toBe(29);
  });

  it("mostra a hora local no formato HH:MM", () => {
    const em = new Date(2026, 11, 30, 9, 5).toISOString();
    expect(horaDoCache(em)).toBe("09:05");
    expect(horaDoCache("não é data")).toBe("--:--");
  });

  it("limpa tudo no Sair", () => {
    guardarLeitura("/tasks", [1]);
    limparCache();
    expect(lerCache("/tasks")).toBeNull();
  });

  it("sem armazenamento, não quebra: só não guarda", () => {
    Object.defineProperty(globalThis, "localStorage", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    expect(() => guardarLeitura("/tasks", [1])).not.toThrow();
    expect(lerCache("/tasks")).toBeNull();
  });
});
