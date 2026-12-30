import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `texto()` avalia na hora em que é chamado. Numa constante de módulo, isso é
 * antes de existir idioma ativo: o texto congela no idioma de import e nenhuma
 * remontagem conserta. Era o item 1 da #640, e o padrão volta fácil — uma
 * `const ABAS = [{ rotulo: texto("...") }]` no topo do arquivo parece certa e
 * só aparece em print em inglês.
 *
 * O teste lê o código de produção e procura `texto(` dentro de bloco de
 * módulo: `const`/`let` de indentação zero, com `[` ou `{`, até o bloco fechar.
 * Chamada dentro de função ou de componente não conta: essas rodam no render.
 */
const RAIZ = __dirname;

function arquivosDeCodigo(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivosDeCodigo(caminho);
    return /\.(ts|tsx)$/.test(nome) && !nome.includes(".test.") && !nome.endsWith(".test-d.ts")
      ? [caminho]
      : [];
  });
}

/** Blocos de módulo que avaliam `texto()` no import. */
function textoEmModulo(codigo: string): number[] {
  const linhas = codigo.split("\n");
  const achados: number[] = [];
  let dentro = false;
  let profundidade = 0;
  let inicio = 0;
  let corpo: string[] = [];

  linhas.forEach((linha, indice) => {
    const numero = indice + 1;
    if (!dentro) {
      const abreModulo =
        /^(export\s+)?(const|let)\s+[A-Za-z_$][\w$]*\s*(:[^=]+)?=\s*[[{]/.test(linha);
      if (!abreModulo) return;
      dentro = true;
      inicio = numero;
      profundidade = (linha.match(/[[{]/g) ?? []).length - (linha.match(/[\]}]/g) ?? []).length;
      corpo = [linha];
      return;
    }

    corpo.push(linha);
    profundidade += (linha.match(/[[{]/g) ?? []).length - (linha.match(/[\]}]/g) ?? []).length;
    if (profundidade > 0) return;

    dentro = false;
    if (corpo.some((l) => /\btexto\(/.test(l))) achados.push(inicio);
  });

  return achados;
}

describe("i18n", () => {
  it("nenhuma constante de módulo avalia texto() no import", () => {
    const problemas = arquivosDeCodigo(RAIZ).flatMap((caminho) =>
      textoEmModulo(readFileSync(caminho, "utf8")).map(
        (linha) => `${relative(RAIZ, caminho)}:${linha}: constante de módulo chama texto(); mova para dentro do componente`,
      ),
    );

    expect(problemas, problemas.join(" | ")).toEqual([]);
  });
});
