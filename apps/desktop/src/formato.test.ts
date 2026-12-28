import { describe, expect, it } from "vitest";
import { formatarData, formatarDataHora, formatarMoeda, formatarNumero, formatarPorcentagem } from "./formato";

/** O `Intl` separa moeda de número com espaço inseparável (U+00A0); no teste
 * comparamos com espaço comum para o `toBe` não brigar com tipografia. */
const semNbsp = (texto: string) => texto.replace(/\u00a0/g, " ");

describe("formatarMoeda", () => {
  it("mostra real sem centavos por padrão", () => {
    expect(semNbsp(formatarMoeda(128400))).toBe("R$ 128.400");
  });

  it("muda o separador com o idioma", () => {
    // Em inglês o `Intl` não separa símbolo e número com espaço.
    expect(semNbsp(formatarMoeda(128400, { idioma: "en" }))).toBe("R$128,400");
  });

  it("aceita outra moeda e centavos", () => {
    const texto = semNbsp(formatarMoeda(12.9, { idioma: "en", moeda: "USD", semCentavos: false }));
    expect(texto).toContain("12.90");
  });

  it("valor inválido vira zero, não NaN", () => {
    expect(semNbsp(formatarMoeda(Number.NaN))).toBe("R$ 0");
  });
});

describe("formatarNumero e porcentagem", () => {
  it("separa milhar como o idioma pede", () => {
    expect(formatarNumero(1284)).toBe("1.284");
    expect(formatarNumero(1284, "en")).toBe("1,284");
  });

  it("porcentagem é ponto, não fração", () => {
    expect(formatarPorcentagem(30)).toBe("30%");
    expect(formatarPorcentagem(12.5, "pt", 1)).toBe("12,5%");
  });
});

describe("formatarData", () => {
  it("curta no padrão do idioma", () => {
    const data = new Date(2026, 11, 28, 14, 32);
    expect(formatarData(data)).toBe("28/12/2026");
    expect(formatarData(data, { idioma: "en" })).toBe("12/28/2026");
  });

  it("longa escreve o mês", () => {
    expect(formatarData(new Date(2026, 11, 28), { estilo: "longa" })).toContain("dezembro");
  });

  it("data inválida vira travessão em vez de Invalid Date", () => {
    expect(formatarData("nada disso")).toBe("—");
    expect(formatarDataHora("nada disso")).toBe("—");
  });

  it("data e hora juntas", () => {
    expect(formatarDataHora(new Date(2026, 11, 28, 14, 32))).toMatch(/^28\/12\/2026/);
  });
});
