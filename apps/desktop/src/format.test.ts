import { describe, expect, it } from "vitest";
import {
  _tamanhoDoCache,
  formatarData,
  formatarDataHora,
  formatarHora,
  formatarMoeda,
  formatarNumero,
  formatarPercentual,
  formatarRelativo,
} from "./format";

/** O Intl usa espaço não separável em alguns locales; o teste compara espaço comum. */
const normal = (s: string) => s.replace(/\u00a0/g, " ");

describe("formatarData", () => {
  it("formata por idioma", () => {
    expect(formatarData("2026-12-28T12:00:00-03:00", "pt")).toBe("28/12/2026");
    expect(formatarData("2026-12-28T12:00:00-03:00", "en")).toBe("12/28/2026");
    expect(formatarData("2026-12-28T12:00:00-03:00", "es")).toBe("28/12/2026");
  });

  it("usa o fuso do app por padrão", () => {
    // 01:00 UTC do dia 29 é 22:00 do dia 28 em São Paulo.
    expect(formatarData("2026-12-29T01:00:00Z", "pt")).toBe("28/12/2026");
    expect(formatarData("2026-12-29T01:00:00Z", "pt", "UTC")).toBe("29/12/2026");
  });

  it("data inválida vira travessão, não 'Invalid Date'", () => {
    expect(formatarData("nao é data")).toBe("—");
  });
});

describe("formatarDataHora e formatarHora", () => {
  it("mostra data e hora", () => {
    expect(normal(formatarDataHora("2026-12-28T14:30:00-03:00", "pt"))).toMatch(/^28\/12\/2026,? 14:30$/);
  });

  it("mostra só a hora", () => {
    expect(formatarHora("2026-12-28T14:30:00-03:00", "pt")).toMatch(/14:30/);
  });
});

describe("formatarRelativo", () => {
  const agora = new Date("2026-12-28T15:00:00-03:00");

  it("corta em agora, horas e data absoluta", () => {
    expect(formatarRelativo("2026-12-28T14:59:30-03:00", "pt", agora)).toBe("agora"); // 30 s
    expect(formatarRelativo("2026-12-28T14:59:00-03:00", "pt", agora)).toBe("há 0 h"); // 60 s
    expect(formatarRelativo("2026-12-28T13:00:00-03:00", "pt", agora)).toBe("há 2 h");
    expect(formatarRelativo("2026-12-27T15:00:00-03:00", "pt", agora)).toBe("27/12/2026"); // 24 h
  });

  it("traduz o relativo", () => {
    expect(formatarRelativo("2026-12-28T13:00:00-03:00", "en", agora)).toBe("2h ago");
    expect(formatarRelativo("2026-12-28T13:00:00-03:00", "es", agora)).toBe("hace 2 h");
    expect(formatarRelativo("2026-12-28T14:59:45-03:00", "en", agora)).toBe("just now");
  });
});

describe("formatarNumero, formatarMoeda e formatarPercentual", () => {
  it("número com separador do idioma", () => {
    expect(formatarNumero(1234.56, "pt")).toBe("1.234,56");
    expect(formatarNumero(1234.56, "en")).toBe("1,234.56");
  });

  it("moeda formatada por locale, sem converter", () => {
    expect(normal(formatarMoeda(1234.56, "pt"))).toContain("1.234,56");
    expect(normal(formatarMoeda(1234.56, "en"))).toContain("1,234.56");
    expect(normal(formatarMoeda(1234.56, "pt"))).toContain("R$");
  });

  it("percentual a partir de pontos percentuais", () => {
    expect(normal(formatarPercentual(34.9, "pt"))).toBe("34,9%");
    expect(normal(formatarPercentual(34.9, "en"))).toBe("34.9%");
  });

  it("valor não finito vira travessão", () => {
    expect(formatarNumero(Number.NaN)).toBe("—");
    expect(formatarMoeda(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("cache de formatters", () => {
  it("não cria um formatter por chamada", () => {
    const antes = _tamanhoDoCache();
    for (let i = 0; i < 50; i++) {
      formatarData("2026-12-28T12:00:00-03:00", "pt");
      formatarNumero(1000 + i, "pt");
    }
    const depois = _tamanhoDoCache();
    expect(depois - antes).toBeLessThanOrEqual(1);
  });
});
