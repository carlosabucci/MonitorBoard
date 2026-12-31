/**
 * A foto do perfil é reduzida antes de virar data URL. O jsdom não decodifica
 * imagem nem tem canvas, então o que dá para prender aqui é o contrato dos
 * dois caminhos: quando a redução não é possível, o plano B entrega a foto
 * crua em vez de nada.
 */
import { describe, expect, it } from "vitest";
import { LADO_DA_FOTO, desenharFoto, lerCru, reduzirFoto } from "./foto-de-perfil";

describe("foto de perfil", () => {
  it("o quadrado guardado é 256", () => {
    expect(LADO_DA_FOTO).toBe(256);
  });

  it("sem canvas, desenhar devolve null em vez de estourar", () => {
    const falsa = { width: 100, height: 100 } as unknown as CanvasImageSource;
    expect(desenharFoto(falsa, 100, 100)).toBeNull();
  });

  it("sem decodificar imagem, reduzir devolve null e o plano B entrega o data URL cru", async () => {
    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });

    expect(await reduzirFoto(arquivo)).toBeNull();
    expect(await lerCru(arquivo)).toMatch(/^data:image\/png;base64,/);
  });
});
