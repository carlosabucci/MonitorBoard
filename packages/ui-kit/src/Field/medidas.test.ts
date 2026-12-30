/**
 * Medidas do Field contra o design-system (#98).
 *
 * jsdom não calcula layout, então o que dá para conferir aqui é a regra: altura
 * vinda do token de controle, rótulo 8px acima da moldura, mensagem de 12px e o
 * halo de foco em cinco camadas — a projeção de 16px a 22% é o que faz o foco
 * parecer aceso em vez de sublinhado.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(join(__dirname, "field.css"), "utf8");

describe("medidas do Field", () => {
  it("a moldura padrão usa o token de 32 e a alta o de 40", () => {
    expect(CSS).toMatch(/\.mb-field__control\s*\{[^}]*--_h:\s*var\(--mb-control-h-md\)/);
    expect(CSS).toMatch(/\.mb-field--alto \.mb-field__control\s*\{[^}]*--_h:\s*var\(--mb-control-h-xl\)/);
  });

  it("a área de texto parte de 103px", () => {
    expect(CSS).toMatch(/min-height:\s*var\(--mb-control-h-area\)/);
  });

  it("o rótulo fica 8px acima da moldura", () => {
    const rotulo = CSS.match(/\.mb-field__label\s*\{([^}]*)\}/);
    expect(rotulo?.[1]).toContain("margin-bottom: 8px");
  });

  it("a mensagem de apoio e de erro tem 12px", () => {
    const mensagem = CSS.match(/\.mb-field__mensagem\s*\{([^}]*)\}/);
    expect(mensagem?.[1]).toContain("font-size: 12px");
  });

  it("o halo de foco é em camadas", () => {
    const foco = CSS.match(/\.mb-field__control:focus-within\s*\{([^}]*)\}/);
    expect(foco, "regra .mb-field__control:focus-within").not.toBeNull();
    const camadas = foco?.[1].match(/color-mix\(/g) ?? [];
    expect(camadas.length).toBe(5);
    expect(foco?.[1]).toContain("0 0 5px");
    expect(foco?.[1]).toContain("0 0 13px 1px");
    expect(foco?.[1]).toContain("0 6px 16px -8px");
  });
});
