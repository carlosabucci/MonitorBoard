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
// Uma pasta por componente: o CSS de cada uma mora dentro dela, então a lista
// é a raiz mais um nível de subpasta, e o caminho relativo é o nome do arquivo.
const arquivos = readdirSync(DIR, { withFileTypes: true })
  .flatMap((e) =>
    e.isDirectory()
      ? readdirSync(join(DIR, e.name)).map((f) => `${e.name}/${f}`)
      : [e.name],
  )
  .filter((f) => f.endsWith(".css"));

const conteudo = (arquivo: string) => {
  const achado = arquivos.find((f) => f === arquivo || f.endsWith(`/${arquivo}`));
  if (!achado) throw new Error(`CSS não encontrado: ${arquivo}`);
  return readFileSync(join(DIR, achado), "utf8");
};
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
  it("a troca de tela entra com 8px em 180ms na curva padrão (#47)", () => {
    const css = conteudo("base.css");
    expect(css).toMatch(/\.mb-anim-rise\s*\{[^}]*mb-rise-in\s+var\(--mb-t-quick\)\s+var\(--mb-ease-standard\)/);
    expect(css).toMatch(/--mb-ease-standard:\s*cubic-bezier\(0\.4,\s*0,\s*0\.2,\s*1\)/);
    expect(css).toMatch(/--mb-t-quick:\s*180ms/);
  });

  it("a lista entra escalonada: 4px, 160ms, 20ms por item, teto de 8 (#49)", () => {
    const css = conteudo("base.css");
    expect(css).toMatch(/@keyframes mb-stagger-in\s*\{\s*from\s*\{[^}]*translateY\(4px\)/);
    expect(css).toMatch(/\.mb-stagger > \*\s*\{[^}]*mb-stagger-in\s+var\(--mb-t-stagger\)/);
    expect(css).toMatch(/--mb-t-stagger:\s*160ms/);
    for (let i = 1; i <= 8; i += 1) {
      expect(css, `item ${i} do escalonamento`).toMatch(
        new RegExp(`\\.mb-stagger > \\*:nth-child\\(${i}\\)\\s*\\{[^}]*animation-delay:\\s*${(i - 1) * 20}ms`)
      );
    }
    // Do 9º em diante não há atraso próprio: entra junto com o 8º.
    expect(css).not.toMatch(/\.mb-stagger > \*:nth-child\(9\)/);
  });

  it("o item de menu afunda no toque e volta com mola (#46)", () => {
    const css = conteudo("menu.css");
    expect(css).toMatch(/\.mb-menu__item:active\s*\{[^}]*transform:\s*scale\(0?\.98\)/);
    expect(css).toMatch(/transform var\(--mb-t-instant\) var\(--mb-ease-spring\)/);
  });
  it("o gráfico se desenha: traço com dashoffset e fatia de rosca em sequência (#53)", () => {
    const css = conteudo("base.css");
    expect(css).toMatch(/@keyframes mb-desenho-traco\s*\{\s*from\s*\{[^}]*stroke-dashoffset:\s*1/);
    expect(css).toMatch(/\.mb-traco-desenho\s*\{[^}]*stroke-dasharray:\s*1/);
    expect(css).toMatch(/\.mb-traco-desenho\s*\{[^}]*animation:\s*mb-desenho-traco\s+700ms\s+var\(--mb-ease-standard\)/);
    expect(css).toMatch(/\.mb-fatia-entra\s*\{[^}]*animation:\s*mb-fade-in/);
  });
});
