/**
 * Contraste dos tokens do painel, no CI.
 *
 * O cálculo vive em `scripts/contraste.mjs` (mesmo script que gera
 * `docs/a11y/contraste.md`), para não existirem duas implementações da fórmula.
 * Aqui só se exige que nenhum par fique abaixo do mínimo, nos dois temas.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error — script sem tipos, de propósito: roda direto no node.
import { avaliar } from "../../../scripts/contraste.mjs";

const CASCA = join(__dirname, "casca.css");

describe("contraste dos tokens do painel", () => {
  const linhas = avaliar(readFileSync(CASCA, "utf8"));

  it("avalia os dois temas", () => {
    expect(new Set(linhas.map((l: { tema: string }) => l.tema))).toEqual(new Set(["claro", "escuro"]));
  });

  it("nenhum par de texto fica abaixo de 4,5:1", () => {
    const falhas = linhas.filter((l: { passa: boolean | null; minimo: number }) => l.passa === false);
    const descricao = falhas
      .map((l: { tema: string; descricao: string; razao: number; minimo: number }) => `${l.tema}/${l.descricao}: ${l.razao.toFixed(2)}:1 < ${l.minimo}:1`)
      .join("; ");
    expect(falhas, descricao).toEqual([]);
  });
});
