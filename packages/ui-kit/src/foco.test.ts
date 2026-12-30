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

  it("o deslocamento negativo do anel fica só onde o anel seria cortado", () => {
    // Duas exceções, e só elas: a aba, cujo indicador precisa ficar dentro do
    // trilho, e o elemento que encosta na borda de um contêiner com `overflow`
    // (célula de tabela e cartão), onde o anel para fora é cortado (#173).
    const PERMITIDOS = new Set(["tabs.css", "base.css"]);
    for (const arquivo of arquivos) {
      const css = conteudo(arquivo);
      const negativo = /outline-offset:\s*-\d/.test(css);
      if (negativo) expect(PERMITIDOS.has(arquivo), `${arquivo} usa offset negativo`).toBe(true);
    }
    // Em `base.css`, o offset negativo existe apenas no bloco dos dois casos
    // que encostam na borda — célula de tabela e célula do calendário —, e o
    // escopo é o elemento, nunca o cartão inteiro (#173, revisão do #718).
    const base = conteudo("base.css");
    expect(base).toMatch(/\.mb-table \.mb-table__td :focus-visible[\s\S]*?\.mb-calendario-dia:focus-visible[\s\S]*?outline-offset:\s*-2px/);
    expect(base, "o anel por dentro não pode pegar o cartão inteiro").not.toMatch(/\.mb-card[^\n]*:focus-visible[^\n]*\n[^}]*outline-offset:\s*-2px/);
  });
});
