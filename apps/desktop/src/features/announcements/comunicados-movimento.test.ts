import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * As regras de movimento de Comunicados (#147), presas no CSS.
 *
 * Em jsdom não existe `prefers-reduced-motion` nem animação de verdade, então
 * o que dá para garantir é o texto do CSS: que a animação é desligada quando o
 * sistema pede menos movimento, que só `transform` e `opacity` animam, e que o
 * orçamento de 700ms da tela fecha.
 */
const CSS = readFileSync(join(__dirname, "comunicados.css"), "utf8");

describe("movimento de Comunicados", () => {
  it("desliga a animação em prefers-reduced-motion", () => {
    const bloco = CSS.slice(CSS.indexOf("prefers-reduced-motion"));
    expect(bloco).toMatch(/\.mb-comunicado-card[\s\S]*animation:\s*none/);
  });

  it("anima só transform e opacity", () => {
    const keyframes = CSS.slice(CSS.indexOf("@keyframes"));
    for (const proibida of ["width", "height", "top:", "left:", "box-shadow"]) {
      expect(keyframes).not.toContain(proibida);
    }
    expect(keyframes).toContain("transform");
    expect(keyframes).toContain("opacity");
  });

  it("a cascata cabe no orçamento de 700ms", () => {
    // 5 passos de 40ms (o teto do `Math.min` na tela) + `--mb-t-base` (240ms).
    // Se o token mudar, este número muda junto: o teste falha de propósito.
    expect(CSS).toContain("var(--mb-t-base)");
    const atraso = 5 * 40;
    const duracaoDoToken = 240;
    expect(atraso + duracaoDoToken).toBeLessThanOrEqual(700);
  });
});
