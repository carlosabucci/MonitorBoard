import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { atrasoDaCascata } from "../../lib/movimento";
import { ORCAMENTO_DE_ENTRADA, duracaoDoToken } from "../../movimento-cascata";

/**
 * As regras de movimento de Comunicados (#147), presas no arquivo.
 *
 * A duração vem do token do ui-kit e o atraso da cascata vem da folha: se
 * alguém mudar um sem o outro, o teste falha.
 */
const CSS = readFileSync(join(__dirname, "comunicados.css"), "utf8");

describe("movimento de Comunicados", () => {
  it("desliga a animação em prefers-reduced-motion", () => {
    const bloco = CSS.slice(CSS.indexOf("prefers-reduced-motion"));
    expect(bloco).toMatch(/\.mb-comunicado-card[^{]*\{[^}]*animation-duration:\s*0\.01ms\s*!important/);
  });

  it("anima só transform e opacity", () => {
    const keyframes = CSS.slice(CSS.indexOf("@keyframes"));
    for (const proibida of ["width", "height", "top:", "left:", "box-shadow"]) {
      expect(keyframes).not.toContain(proibida);
    }
    expect(keyframes).toContain("transform");
    expect(keyframes).toContain("opacity");
  });

  it("a cascata cabe no orçamento de entrada", () => {
    // O atraso aqui é inline (a lista é renderizada pela tela), então o número
    // vem do helper que a tela usa — e a duração, do token do kit.
    expect(atrasoDaCascata(6) + duracaoDoToken("--mb-t-base")).toBeLessThanOrEqual(ORCAMENTO_DE_ENTRADA);
    expect(atrasoDaCascata(0)).toBe(0);
  });
});
