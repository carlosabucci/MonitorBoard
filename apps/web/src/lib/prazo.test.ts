import { describe, expect, it } from "vitest";
import { prazoDoProjeto } from "./prazo";

describe("prazo do projeto (#886)", () => {
  it("formata o instante ISO que a API manda", () => {
    expect(prazoDoProjeto("2026-12-28T00:00:00.000Z")).toBe("28 dez 2026");
    expect(prazoDoProjeto("2026-12-28T00:00:00.000Z", false)).toBe("28 dez");
  });

  it("sem prazo é travessão, não 'Invalid Date'", () => {
    expect(prazoDoProjeto(null)).toBe("—");
    expect(prazoDoProjeto(undefined)).toBe("—");
    expect(prazoDoProjeto("")).toBe("—");
  });

  it("texto já formatado não vira data: é o que a API fazia e a tela mostrava como —", () => {
    expect(prazoDoProjeto("28 de dez.")).toBe("—");
  });
});
