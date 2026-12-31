/**
 * A poda da fila de avisos: o que passa do teto sai de vez.
 *
 * Antes a fila crescia sem limite — o excedente ficava no array, invisível
 * (a tela mostra só os últimos) e voltando a aparecer conforme os da frente
 * saíam.
 */
import { describe, expect, it } from "vitest";
import { podarFila } from "./fila";

const aviso = (id: number, tone?: "info" | "success" | "danger") => ({ id, tone });

describe("podarFila", () => {
  it("fila dentro do teto fica como está", () => {
    const fila = [aviso(1), aviso(2)];
    expect(podarFila(fila, 3)).toBe(fila);
  });

  it("passando do teto, o mais antigo sai", () => {
    const fila = [aviso(1), aviso(2), aviso(3), aviso(4), aviso(5)];
    expect(podarFila(fila, 3).map((t) => t.id)).toEqual([3, 4, 5]);
  });

  it("danger não sai pela poda: erro que some sem ser lido volta", () => {
    const fila = [aviso(1, "danger"), aviso(2), aviso(3), aviso(4)];
    expect(podarFila(fila, 2).map((t) => t.id)).toEqual([1, 4]);
  });

  it("só com danger, a fila passa do teto em vez de perder o erro", () => {
    const fila = [aviso(1, "danger"), aviso(2, "danger"), aviso(3, "danger")];
    expect(podarFila(fila, 1).map((t) => t.id)).toEqual([1, 2, 3]);
  });
});
