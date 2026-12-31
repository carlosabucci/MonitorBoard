import { afterEach, describe, expect, it, vi } from "vitest";
import { agora } from "./agora";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("o agora da demonstração", () => {
  it("sem a variável, é o relógio de verdade", () => {
    const antes = Date.now();
    const instante = agora().getTime();
    const depois = Date.now();
    expect(instante).toBeGreaterThanOrEqual(antes);
    expect(instante).toBeLessThanOrEqual(depois);
  });

  it("com MB_MOCKS_AGORA, é exatamente o instante pedido", () => {
    vi.stubEnv("MB_MOCKS_AGORA", "2026-12-30T23:50:00-03:00");
    expect(agora().toISOString()).toBe("2026-12-31T02:50:00.000Z");
  });

  it("cada chamada devolve um objeto novo, para quem altera a data não vazar", () => {
    vi.stubEnv("MB_MOCKS_AGORA", "2026-12-30T23:50:00-03:00");
    const primeiro = agora();
    primeiro.setFullYear(1999);
    expect(agora().getFullYear()).toBe(2026);
  });

  it("valor inválido falha alto em vez de virar Invalid Date na tela", () => {
    vi.stubEnv("MB_MOCKS_AGORA", "30/12/2026");
    expect(() => agora()).toThrow(/MB_MOCKS_AGORA inválida/);
  });
});
