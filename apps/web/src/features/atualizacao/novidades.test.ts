import { afterEach, describe, expect, it } from "vitest";
import {
  canalDaVersao,
  guardarNovidades,
  linhasDasNovidades,
  marcarNovidadesVistas,
  novidadesDaVersao,
  novidadesNaoVistas,
} from "./novidades";

/**
 * "O que mudou" (#876): o canal vem da versão e as notas ficam guardadas antes
 * do reinício, porque depois de instalar o app não tem mais o objeto da
 * atualização para ler.
 */
describe("novidades da versão", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("deriva o canal da versão", () => {
    expect(canalDaVersao("1.2.0-beta.1")).toBe("beta");
    expect(canalDaVersao("1.0.1")).toBe("estavel");
    expect(canalDaVersao(null)).toBe("estavel");
    expect(canalDaVersao("")).toBe("estavel");
  });

  it("guarda as notas e mostra uma vez por versão", () => {
    guardarNovidades("1.0.2", "## Correções\n- arruma o login");

    expect(novidadesDaVersao("1.0.2")).toContain("arruma o login");
    // Ainda não foi vista: é o caso de abrir o diálogo na primeira abertura.
    expect(novidadesNaoVistas("1.0.2")).toContain("arruma o login");

    marcarNovidadesVistas("1.0.2");

    expect(novidadesNaoVistas("1.0.2")).toBeNull();
    // Vista não é apagada: Configurações › "Ver o que mudou" continua funcionando.
    expect(novidadesDaVersao("1.0.2")).toContain("arruma o login");
  });

  it("não inventa novidades para versão sem nota", () => {
    expect(novidadesNaoVistas("9.9.9")).toBeNull();
    expect(novidadesDaVersao("9.9.9")).toBeNull();
  });

  it("não guarda nota vazia", () => {
    guardarNovidades("1.0.3", "");
    guardarNovidades("1.0.3", null);

    expect(novidadesDaVersao("1.0.3")).toBeNull();
  });

  it("lê o markdown do changelog no recorte da tela", () => {
    const linhas = linhasDasNovidades(
      ["# MonitorBoard 1.0.2", "", "- arruma o login", "* tira o atalho morto", "Corpo solto"].join("\n"),
    );

    expect(linhas).toEqual([
      { tipo: "titulo", texto: "MonitorBoard 1.0.2" },
      { tipo: "item", texto: "arruma o login" },
      { tipo: "item", texto: "tira o atalho morto" },
      { tipo: "texto", texto: "Corpo solto" },
    ]);
  });

  it("devolve lista vazia para nota vazia", () => {
    expect(linhasDasNovidades("")).toEqual([]);
    expect(linhasDasNovidades("   \n\n")).toEqual([]);
  });
});
