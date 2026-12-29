/**
 * O ui-kit tem a invariante dele (`packages/ui-kit/src/movimento.test.ts`). O
 * app tem as folhas próprias — `App.css` e `casca.css` — e nenhuma delas é
 * coberta por aquele teste. Este é o mesmo contrato, do lado do app: folha que
 * anima precisa desligar em `prefers-reduced-motion`.
 *
 * Também é texto de CSS, e pelo mesmo motivo do kit: em jsdom a preferência não
 * existe, então a única prova possível é a regra estar no arquivo.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = __dirname;
const folhas = readdirSync(DIR).filter((f) => f.endsWith(".css"));
const conteudo = (arquivo: string) => readFileSync(join(DIR, arquivo), "utf8");
const anima = (css: string) => /(^|\s)animation:/.test(css);

describe("movimento reduzido nas folhas do app", () => {
  it("existe folha de estilo para o teste olhar", () => {
    expect(folhas.length).toBeGreaterThan(0);
  });

  it("toda folha do app que anima desliga em prefers-reduced-motion", () => {
    const semRegra = folhas.filter((f) => {
      const css = conteudo(f);
      return anima(css) && !css.includes("prefers-reduced-motion");
    });
    expect(semRegra, `folhas que animam sem regra de reduced-motion: ${semRegra.join(", ")}`).toEqual([]);
  });

  it("a regra zera a duração, não deixa mais lenta", () => {
    for (const arquivo of folhas) {
      const css = conteudo(arquivo);
      if (!css.includes("prefers-reduced-motion")) continue;
      const bloco = css.slice(css.indexOf("prefers-reduced-motion"));
      expect(bloco, `${arquivo}: reduced-motion precisa zerar animation-duration`).toMatch(
        /animation-duration:\s*(0?\.0*1ms|0s|0ms)\s*!important/
      );
    }
  });

  it("os halos de fundo e o ponto de papel param de vez, em vez de girar devagar", () => {
    const css = conteudo("App.css");
    const bloco = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(bloco).toMatch(/\.bg-blob\s*\{[^}]*animation:\s*none\s*!important/);
    expect(bloco).toMatch(/\.role-chip-dot\s*\{[^}]*animation:\s*none\s*!important/);
  });
  it("a troca de tela usa a entrada do kit, não a curva antiga (#47)", () => {
    const css = conteudo("App.css");
    const bloco = css.slice(css.indexOf(".page.active {")).slice(0, 400);
    expect(bloco).toMatch(/animation:\s*mb-rise-in var\(--mb-t-quick\) var\(--mb-ease-standard\)/);
    expect(bloco).not.toMatch(/pageEnter/);
  });
  it("a lateral recolhe em 350ms e os rótulos somem em 120ms antes (#54)", () => {
    const css = conteudo("casca.css");
    expect(css).toMatch(/\.sidebar\s*\{[^}]*width 350ms/);
    expect(css).toMatch(/\.sidebar \.nav-link-label[^{]*\{[^}]*opacity 120ms/);
    expect(css).toMatch(/\.sidebar\.sidebar-recolhida\s*\{[^}]*width:\s*64px/);
    // Rótulo fora do fluxo ao recolher: no fluxo, o ícone sairia cortado na borda.
    expect(css).toMatch(/\.sidebar\.sidebar-recolhida \.nav-link-label[^{]*\{[^}]*position:\s*absolute/);
  });
});
