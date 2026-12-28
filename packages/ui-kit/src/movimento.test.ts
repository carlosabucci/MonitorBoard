/**
 * Movimento no ui-kit: as regras que valem para todo primitivo que anima.
 *
 * Estes testes leem os CSS do pacote. Parece estranho testar texto de CSS, mas
 * o que está em jogo é uma invariante que não dá para checar pelo DOM: em
 * jsdom não existe `prefers-reduced-motion`, então o único jeito de garantir que
 * a animação é desligada é a regra estar no arquivo.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = join(__dirname);
const arquivos = readdirSync(DIR).filter((f) => f.endsWith(".css"));

const conteudo = (arquivo: string) => readFileSync(join(DIR, arquivo), "utf8");
const anima = (css: string) => /(^|\s)animation:/.test(css);

describe("movimento do ui-kit", () => {
  it("todo CSS que anima desliga a animação em prefers-reduced-motion", () => {
    const semRegra = arquivos.filter((f) => {
      const css = conteudo(f);
      return anima(css) && !css.includes("prefers-reduced-motion");
    });
    expect(semRegra, `arquivos que animam sem regra de reduced-motion: ${semRegra.join(", ")}`).toEqual([]);
  });

  it("reduced-motion desliga a animação, não deixa mais lenta", () => {
    for (const arquivo of arquivos) {
      const css = conteudo(arquivo);
      if (!css.includes("prefers-reduced-motion")) continue;
      const bloco = css.slice(css.indexOf("prefers-reduced-motion"));
      if (arquivo === "base.css") {
        // base.css é o desligamento global (`.mb-ui *`): zera duração e atraso
        // de tudo que está dentro da árvore do kit.
        expect(bloco).toMatch(/animation-duration:\s*1ms\s*!important/);
        expect(bloco).toMatch(/transition-duration:\s*1ms\s*!important/);
        continue;
      }
      // Nos componentes a animação some de vez: nada de versão "mais lenta".
      expect(bloco, `${arquivo}: reduced-motion deve zerar a animação`).toMatch(/animation:\s*none/);
    }
  });

  it("o brilho do esqueleto anda em transform, não em background-position", () => {
    const css = conteudo("skeleton.css");
    expect(css).toMatch(/@keyframes mb-skeleton-brilho/);
    expect(css).toMatch(/translateX\(100%\)/);
    expect(css).not.toMatch(/animation:[^;]*background/);
  });

  it("o esqueleto usa a duração da especificação: 1,2s linear", () => {
    expect(conteudo("skeleton.css")).toMatch(/animation:\s*mb-skeleton-brilho\s+1\.2s\s+linear/);
  });

  it("o toast entra por baixo e sai por cima, com as duas animações declaradas", () => {
    const css = conteudo("toast.css");
    expect(css).toMatch(/@keyframes mb-toast-entra/);
    expect(css).toMatch(/@keyframes mb-toast-sai/);
    expect(css).toMatch(/translateY\(8px\)/);   // entra de baixo
    expect(css).toMatch(/translateY\(-8px\)/);  // sai por cima
  });
});
