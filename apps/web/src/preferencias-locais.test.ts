import { beforeEach, describe, expect, it } from "vitest";
import {
  CHAVE_FORMATO_DATA,
  CHAVE_IDIOMA,
  CHAVE_SILENCIO,
  CHAVE_TEMA,
  formatoDeDataSalvo,
  guardarFormatoDeData,
  guardarIdioma,
  guardarSilencio,
  guardarTema,
  idiomaSalvo,
  silencioLigado,
  temaSalvo,
} from "./platform/preferencias-locais";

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

/**
 * Silêncio das notificações nativas e formato de data também são preferência de
 * primeiro render: quem desligou o silêncio não pode receber uma notificação do
 * sistema antes de a API responder.
 */
describe("preferências locais › silêncio e formato de data", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("sem nada guardado, o silêncio está desligado e o formato é o padrão", () => {
    expect(silencioLigado()).toBe(false);
    expect(formatoDeDataSalvo()).toBeNull();
  });

  it("guarda o silêncio ligado e desligado", () => {
    guardarSilencio(true);
    expect(localStorage.getItem(CHAVE_SILENCIO)).toBe("1");
    expect(silencioLigado()).toBe(true);

    guardarSilencio(false);
    expect(localStorage.getItem(CHAVE_SILENCIO)).toBe("0");
    expect(silencioLigado()).toBe(false);
  });

  it("guarda o formato de data escolhido", () => {
    guardarFormatoDeData("iso");
    expect(localStorage.getItem(CHAVE_FORMATO_DATA)).toBe("iso");
    expect(formatoDeDataSalvo()).toBe("iso");
  });
});

/**
 * Navegador com armazenamento bloqueado (modo privado, política de cookie) não
 * pode derrubar a tela: cada leitura cai no padrão e cada gravação é ignorada.
 */
describe("preferências locais › sem armazenamento", () => {
  beforeEach(() => {
    const bloqueado = () => {
      throw new Error("armazenamento bloqueado");
    };
    Object.defineProperty(globalThis, "localStorage", {
      value: { getItem: bloqueado, setItem: bloqueado, removeItem: bloqueado, clear: () => undefined },
      configurable: true,
      writable: true,
    });
  });

  it("as leituras caem no padrão do app", () => {
    expect(idiomaSalvo()).toBe("pt");
    expect(temaSalvo()).toBe(true);
    expect(silencioLigado()).toBe(false);
    expect(formatoDeDataSalvo()).toBeNull();
  });

  it("as gravações não lançam", () => {
    expect(() => guardarIdioma("en")).not.toThrow();
    expect(() => guardarTema(false)).not.toThrow();
    expect(() => guardarSilencio(true)).not.toThrow();
    expect(() => guardarFormatoDeData("curto")).not.toThrow();
  });
});
