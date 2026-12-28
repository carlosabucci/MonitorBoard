/**
 * Foco de teclado no ui-kit: um anel só, e nenhum elemento interativo sem
 * substituto quando alguém tira o anel do navegador.
 *
 * Como em `movimento.test.ts`, o que se testa é o arquivo de CSS: jsdom não
 * calcula cascata nem `:focus-visible`, então a garantia de que a regra existe
 * é ela estar escrita.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DIR = __dirname;
const arquivos = readdirSync(DIR).filter((f) => f.endsWith(".css"));
const conteudo = (arquivo: string) => readFileSync(join(DIR, arquivo), "utf8");

describe("foco do ui-kit", () => {
  it("o anel é um token, não um valor repetido em cada componente", () => {
    // Nenhum arquivo escreve o anel por extenso: nem os componentes, nem a
    // definição do token (que usa `--mb-focus-ring: 2px solid …`, sem `outline`).
    const soltos = arquivos.filter((f) => /outline:\s*2px solid/.test(conteudo(f)));
    expect(soltos, `anel escrito por extenso: ${soltos.join(", ")}`).toEqual([]);
    expect(conteudo("base.css")).toMatch(/--mb-focus-ring:\s*2px solid var\(--mb-accent\)/);
    expect(conteudo("base.css")).toMatch(/--mb-focus-offset:\s*2px/);
  });

  it("existe uma regra global de foco para o que não declara a própria", () => {
    expect(conteudo("base.css")).toMatch(/\.mb-ui :focus-visible\s*\{[^}]*outline:\s*var\(--mb-focus-ring\)/);
  });

  it("quem tira o outline do navegador deixa um substituto no mesmo arquivo", () => {
    const semSubstituto = arquivos.filter((f) => {
      const css = conteudo(f);
      const tira = /outline:\s*(none|0)\b/.test(css);
      const poe = /:focus-visible|:focus-within/.test(css);
      return tira && !poe;
    });
    expect(semSubstituto, `arquivos que removem o outline sem substituto: ${semSubstituto.join(", ")}`).toEqual([]);
  });

  it("o deslocamento do anel não fica negativo fora da aba, que precisa ficar dentro", () => {
    for (const arquivo of arquivos) {
      const css = conteudo(arquivo);
      const negativo = /outline-offset:\s*-\d/.test(css);
      if (negativo) expect(arquivo, "só a aba usa offset negativo").toBe("tabs.css");
    }
  });
});
