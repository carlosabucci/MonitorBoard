/**
 * `tentarApi` é o caminho de quem precisa saber que a API falhou (#286).
 * `tryApi` continua devolvendo `undefined` em falha, e é por isso que a busca do
 * painel usava `tryApi` e nunca via erro nenhum.
 */
import { describe, expect, it } from "vitest";
import { tentarApi } from "./api";

describe("tentarApi", () => {
  it("devolve o dado quando a busca dá certo", async () => {
    const r = await tentarApi(async () => 42);
    expect(r).toEqual({ dados: 42, erro: null });
  });

  it("devolve o erro quando a busca falha, sem engolir", async () => {
    const erro = new Error("500");
    const r = await tentarApi(async () => {
      throw erro;
    });
    expect(r.dados).toBeNull();
    expect(r.erro).toBe(erro);
  });
});
