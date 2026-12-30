import { describe, expect, it } from "vitest";
import { escolherFalha } from "./falha-forcada";

const dev = { dev: true, demonstracao: false };

describe("falha forçada em desenvolvimento (#169)", () => {
  it("em produção não vale nada, nem com o parâmetro na URL", () => {
    expect(escolherFalha({ dev: false, demonstracao: false, busca: "?falha=offline", armazenado: "offline" })).toBeNull();
  });

  it("no modo de demonstração vale, porque é onde a tela nunca falha sozinha", () => {
    expect(
      escolherFalha({ dev: false, demonstracao: true, busca: "?falha=timeout", armazenado: null }),
    ).toBe("timeout");
  });

  it("entende os quatro tipos", () => {
    const buscar = (busca: string) => escolherFalha({ ...dev, busca, armazenado: null });
    expect(buscar("?falha=offline")).toBe("offline");
    expect(buscar("?falha=timeout")).toBe("timeout");
    expect(buscar("?falha=parse")).toBe("parse");
    expect(buscar("?falha=500")).toBe("http");
  });

  it("aceita o apelido em português e ignora maiúsculas", () => {
    expect(escolherFalha({ ...dev, busca: "?falha=ERRO", armazenado: null })).toBe("http");
    expect(escolherFalha({ ...dev, busca: "?falha=Offline", armazenado: null })).toBe("offline");
  });

  it("sem parâmetro, vale o que está guardado", () => {
    expect(escolherFalha({ ...dev, busca: "", armazenado: "parse" })).toBe("parse");
  });

  it("o parâmetro ganha do que está guardado", () => {
    expect(escolherFalha({ ...dev, busca: "?falha=timeout", armazenado: "offline" })).toBe("timeout");
  });

  it("valor desconhecido não liga falha nenhuma", () => {
    expect(escolherFalha({ ...dev, busca: "?falha=qualquer-coisa", armazenado: null })).toBeNull();
    expect(escolherFalha({ ...dev, busca: "", armazenado: null })).toBeNull();
  });
});
