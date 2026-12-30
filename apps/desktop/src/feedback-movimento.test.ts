import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { atrasoDaCascata } from "./lib/movimento";
import { ORCAMENTO_DE_ENTRADA, duracaoDoToken, maiorAtraso } from "./movimento-cascata";

/**
 * As regras de movimento de Feedback (#148), presas no arquivo.
 *
 * Em jsdom não existe `prefers-reduced-motion` nem animação de verdade, então
 * o que dá para garantir é o CSS — e os números são lidos de onde eles moram:
 * a duração vem do token do ui-kit e o atraso vem da folha, não de uma conta
 * repetida no teste.
 */
const CSS = readFileSync(join(__dirname, "feedback.css"), "utf8");

describe("movimento de Feedback", () => {
  it("desliga animação e transição em prefers-reduced-motion", () => {
    const bloco = CSS.slice(CSS.indexOf("prefers-reduced-motion"));
    expect(bloco).toMatch(/tbody tr\s*\{[^}]*animation-duration:\s*0\.01ms\s*!important/);
    expect(bloco).toMatch(/\.mb-badge\s*\{[^}]*transition-duration:\s*0\.01ms\s*!important/);
  });

  it("a entrada anima só transform e opacity", () => {
    const keyframes = CSS.slice(CSS.indexOf("@keyframes"));
    for (const proibida of ["width", "height", "top:", "left:", "box-shadow"]) {
      expect(keyframes).not.toContain(proibida);
    }
    expect(keyframes).toContain("transform");
    expect(keyframes).toContain("opacity");
  });

  it("o selo transita em 180ms, com o token do kit", () => {
    expect(CSS).toMatch(/transition:[\s\S]*background-color var\(--mb-t-quick\)/);
    expect(duracaoDoToken("--mb-t-quick")).toBe(180);
  });

  it("a cascata do CSS bate com o teto do código", () => {
    // Do sexto item em diante todos entram juntos: o atraso do CSS tem de ser
    // o mesmo que o helper devolve para o item seguinte ao teto.
    expect(maiorAtraso(CSS)).toBe(atrasoDaCascata(6));
  });

  it("a cascata cabe no orçamento de entrada", () => {
    expect(maiorAtraso(CSS) + duracaoDoToken("--mb-t-base")).toBeLessThanOrEqual(ORCAMENTO_DE_ENTRADA);
  });
});
