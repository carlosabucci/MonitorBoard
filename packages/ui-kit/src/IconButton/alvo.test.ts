/**
 * O alvo de toque do IconButton (#96).
 *
 * O botão de 28px é menor que os 32×32 que o critério de alvo pede. A área é
 * estendida 2px para fora por um `::before`, então o alvo efetivo tem 32 sem
 * nenhuma medida do desenho mudar. Isso é CSS puro: o teste confere a regra no
 * arquivo, porque jsdom não calcula layout.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(join(__dirname, "icon-button.css"), "utf8");

describe("alvo de toque do IconButton", () => {
  it("o botão de 28px estende a área para 32×32", () => {
    const regra = CSS.match(/\.mb-iconbtn--sm::before\s*\{([^}]*)\}/);
    expect(regra, "regra .mb-iconbtn--sm::before").not.toBeNull();
    expect(regra?.[1]).toContain("position: absolute");
    expect(regra?.[1]).toContain("inset: -2px");
  });

  it("os três tamanhos vêm do token de altura de controle", () => {
    for (const [classe, token] of [
      ["sm", "--mb-control-h-sm"],
      ["md", "--mb-control-h-md"],
      ["lg", "--mb-control-h-xl"],
    ]) {
      expect(CSS, `tamanho ${classe}`).toMatch(
        new RegExp(`\\.mb-iconbtn--${classe}\\s*\\{[^}]*--_lado:\\s*var\\(${token}\\)`),
      );
    }
  });
});
