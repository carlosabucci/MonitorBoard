import { beforeEach, describe, expect, it } from "vitest";
import { CHAVE_IDIOMA, CHAVE_TEMA, guardarIdioma, guardarTema, idiomaSalvo, temaSalvo } from "./platform/preferencias-locais";

/**
 * O primeiro render precisa sair com a escolha da pessoa: é o que evita a tela
 * abrir em português/tema padrão e trocar na frente quando a API responde.
 */
describe("preferências locais", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("sem nada guardado, o padrão do app é português e escuro", () => {
    expect(idiomaSalvo()).toBe("pt");
    expect(temaSalvo()).toBe(true);
  });

  it("devolve o idioma guardado", () => {
    guardarIdioma("en");
    expect(idiomaSalvo()).toBe("en");
    expect(localStorage.getItem(CHAVE_IDIOMA)).toBe("en");
  });

  it("ignora idioma que o app não tem", () => {
    localStorage.setItem(CHAVE_IDIOMA, "fr");
    expect(idiomaSalvo()).toBe("pt");
  });

  it("devolve o tema guardado, inclusive o claro", () => {
    guardarTema(false);
    expect(temaSalvo()).toBe(false);
    expect(localStorage.getItem(CHAVE_TEMA)).toBe("claro");

    guardarTema(true);
    expect(temaSalvo()).toBe(true);
  });
});
