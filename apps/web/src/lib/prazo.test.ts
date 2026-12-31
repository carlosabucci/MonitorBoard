import { describe, expect, it } from "vitest";
import { diaDoPrazo, prazoDoCartao, prazoDoProjeto } from "./prazo";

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

/**
 * O dia do prazo no fuso de quem usa (#41, fatia "prazo com fuso").
 *
 * Data de calendário sem hora chega como `2026-12-28`, e `new Date` lê isso
 * como meia-noite UTC: em São Paulo, 27/12 às 21h. A tarefa que vence dia 28
 * aparecia como "27 dez" e ficava atrasada um dia antes.
 */
describe("diaDoPrazo", () => {
  it("lê data sem hora ao meio-dia local, sem recuar o dia", () => {
    const d = diaDoPrazo("2026-12-28");
    expect(d.getDate()).toBe(28);
    expect(d.getMonth()).toBe(11);
    expect(d.getFullYear()).toBe(2026);
  });

  it("data com hora é o instante que veio, sem ajuste", () => {
    const d = diaDoPrazo("2026-12-28T18:20:00-03:00");
    expect(d.getDate()).toBe(28);
    expect(d.getHours()).toBe(18);
  });

  it("prazo que vence hoje não conta como atrasado", () => {
    const hoje = new Date(2026, 11, 28, 9, 0, 0);
    const prazo = diaDoPrazo("2026-12-28");
    const inicioDoDia = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    expect(inicioDoDia(prazo) < inicioDoDia(hoje)).toBe(false);
  });
});

describe("prazoDoCartao", () => {
  it("mostra o dia que a pessoa vive, não o dia do UTC", () => {
    expect(prazoDoCartao("2026-12-28")).toEqual({ dia: "28", mes: "DEZ" });
  });

  it("data com hora é o instante que veio", () => {
    expect(prazoDoCartao("2026-12-28T18:20:00-03:00")).toEqual({ dia: "28", mes: "DEZ" });
  });
});
