import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * A formatação de data, número e moeda tem um lugar só: `format.ts`.
 *
 * O jeito de furar isso é silencioso: alguém precisa de uma data numa tela nova,
 * chama `toLocaleDateString("pt-BR")` direto e o app volta a ter duas
 * formatações — a que segue o idioma e a que não segue. O `Intl` que o
 * `format.ts` monta tem cache e fuso; a chamada solta não tem nenhum dos dois.
 *
 * Como em `foco.test.ts`, o que se testa é o código escrito: jsdom não vê a
 * diferença entre `28/12/2026` e `12/28/2026`.
 */
const RAIZ = __dirname;

/** `format.ts` é o dono da formatação; o teste dele fica de fora. */
const PERMITIDOS = new Set(["format.ts"]);

function arquivosDeCodigo(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivosDeCodigo(caminho);
    return /\.(ts|tsx)$/.test(nome) && !nome.includes(".test.") ? [caminho] : [];
  });
}

describe("formatação", () => {
  it("não chama toLocale* fora do format.ts", () => {
    const soltos = arquivosDeCodigo(RAIZ)
      .filter((caminho) => !PERMITIDOS.has(relative(RAIZ, caminho)))
      .filter((caminho) => /toLocale(Date|Time)?String\(/.test(readFileSync(caminho, "utf8")))
      .map((caminho) => relative(RAIZ, caminho));

    expect(soltos, `formatação fora do format.ts: ${soltos.join(", ")}`).toEqual([]);
  });
});
