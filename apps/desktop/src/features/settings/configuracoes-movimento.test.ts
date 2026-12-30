import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ORCAMENTO_DE_ENTRADA, duracaoDoToken } from "../../movimento-cascata";

/**
 * As regras de movimento de Configurações (#149), presas no arquivo.
 *
 * Em jsdom não existe `prefers-reduced-motion` nem animação de verdade; o que
 * dá para garantir é o CSS — e os números vêm do token do kit, não de uma
 * constante repetida aqui.
 */
const CSS = readFileSync(join(__dirname, "configuracoes.css"), "utf8");

describe("movimento de Configurações", () => {
  it("desliga animação e transições em prefers-reduced-motion", () => {
    const bloco = CSS.slice(CSS.indexOf("prefers-reduced-motion"));
    expect(bloco).toMatch(/\.mb-config-secao\s*\{[^}]*animation-duration:\s*0\.01ms\s*!important/);
    expect(bloco).toMatch(/\.mb-config-interruptor,\s*\.mb-config-botao\s*\{[^}]*transition-duration:\s*0\.01ms\s*!important/);
  });

  it("o fade da seção anima só opacity", () => {
    const keyframes = CSS.match(/@keyframes mb-config-entra \{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(keyframes).not.toBe("");
    for (const proibida of ["width", "height", "top:", "left:", "box-shadow", "transform"]) {
      expect(keyframes).not.toContain(proibida);
    }
    expect(keyframes).toContain("opacity");
  });

  it("o interruptor desliza com a mola e transita a cor, ambos em 180ms", () => {
    expect(CSS).toMatch(/\.mb-config-botao\s*\{[^}]*transform var\(--mb-t-quick\) var\(--mb-ease-spring\)/);
    expect(CSS).toMatch(/\.mb-config-interruptor\s*\{[^}]*background-color var\(--mb-t-quick\)/);
    expect(duracaoDoToken("--mb-t-quick")).toBe(180);
  });

  it("o fade cabe no orçamento de entrada", () => {
    // O teste tem de olhar a folha: sem isto, um fade de 3s passaria — a
    // duração do token é 180ms, mas quem manda na tela é o que está escrito
    // no `animation` do `.mb-config-secao`.
    const regra = CSS.match(/\.mb-config-secao\s*\{[^}]*\}/)?.[0] ?? "";
    expect(regra).toMatch(/animation:\s*mb-config-entra var\(--mb-t-quick\)/);
    const duracao = duracaoDoToken("--mb-t-quick");
    expect(regra).toContain("var(--mb-t-quick)");
    expect(duracao).toBeLessThanOrEqual(ORCAMENTO_DE_ENTRADA);
  });
});
