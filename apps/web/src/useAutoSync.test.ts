/**
 * O hash do polling parava nos primeiros 4000 caracteres: duas listas grandes
 * que só diferissem no fim davam o mesmo hash, o `setIfChanged` não via mudança
 * e a tela ficava velha para sempre.
 */
import { describe, expect, it } from "vitest";
import { quickHash } from "./useAutoSync";

describe("quickHash", () => {
  it("duas listas que só diferem depois dos 4000 caracteres têm hashes diferentes", () => {
    const base = Array.from({ length: 300 }, (_, i) => ({
      id: `t${i}`,
      titulo: "tarefa de exemplo com algum texto",
      concluida: false,
    }));
    const mudada = base.map((t, i) => (i === 299 ? { ...t, concluida: true } : t));

    expect(JSON.stringify(base).length).toBeGreaterThan(4000);
    expect(quickHash(base)).not.toBe(quickHash(mudada));
  });

  it("o mesmo valor dá o mesmo hash", () => {
    expect(quickHash([{ a: 1 }, { b: 2 }])).toBe(quickHash([{ a: 1 }, { b: 2 }]));
  });
});
