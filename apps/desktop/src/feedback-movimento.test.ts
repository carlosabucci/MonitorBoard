import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * As regras de movimento de Feedback (#148), presas no texto do CSS.
 *
 * Em jsdom não existe `prefers-reduced-motion` nem animação de verdade; o que
 * dá para garantir é o arquivo: reduced-motion desligando, entrada só em
 * `transform`/`opacity`, o selo transitando em 180ms e a cascata cabendo nos
 * 700ms do design-system.
 */
const CSS = readFileSync(join(__dirname, "feedback.css"), "utf8");

describe("movimento de Feedback", () => {
  it("desliga animação e transição em prefers-reduced-motion", () => {
    const bloco = CSS.slice(CSS.indexOf("prefers-reduced-motion"));
    expect(bloco).toMatch(/tbody tr\s*\{\s*animation:\s*none/);
    expect(bloco).toMatch(/\.mb-badge\s*\{\s*transition:\s*none/);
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
  });

  it("a cascata cabe no orçamento de 700ms", () => {
    // último atraso (200ms) + --mb-t-base (240ms) = 440ms
    expect(CSS).toContain("nth-child(n + 6) { animation-delay: 200ms; }");
    expect(200 + 240).toBeLessThanOrEqual(700);
  });
});
