import { describe, expect, it } from "vitest";
import { texto } from "@monitorboard/i18n";
import { mensagemDoAviso } from "./mensagem-do-aviso";

describe("mensagemDoAviso", () => {
  it("sem falha não há aviso", () => {
    expect(mensagemDoAviso([null, null])).toBeNull();
  });

  it("uma falha offline fala de conexão", () => {
    expect(mensagemDoAviso(["offline", null])).toBe(texto("comum.semConexao"));
  });

  it("uma falha de prazo fala de demora", () => {
    expect(mensagemDoAviso([null, "timeout"])).toBe(texto("comum.apiLenta"));
  });

  it("duas falhas do mesmo tipo mantêm a mensagem do tipo", () => {
    expect(mensagemDoAviso(["timeout", "timeout"])).toBe(texto("comum.apiLenta"));
  });

  it("falhas de tipos diferentes usam a frase genérica", () => {
    // Antes o aviso mostrava só a primeira ("sem conexão") e escondia o 500.
    expect(mensagemDoAviso(["offline", "http"])).toBe(texto("comum.apiIndisponivel"));
  });

  it("a segunda frase só aparece quando havia conteúdo na tela", () => {
    // Tela vazia: prometer "o que já estava na tela continua aí" seria mentira.
    expect(mensagemDoAviso(["offline"], false)).not.toContain(texto("comum.aviso.conteudoMantido"));
    expect(mensagemDoAviso(["offline"], true)).toBe(
      `${texto("comum.semConexao")} ${texto("comum.aviso.conteudoMantido")}`,
    );
    expect(mensagemDoAviso(["timeout", "http"], true)).toContain(texto("comum.aviso.conteudoMantido"));
  });
});
