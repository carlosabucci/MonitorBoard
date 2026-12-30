import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * `texto()` sem idioma é a regra: quem manda no idioma é a preferência salva, e
 * `texto(chave)` já a usa.
 *
 * O jeito de furar isso é silencioso e comum: para passar variáveis é preciso
 * passar o segundo argumento, e o segundo argumento é o idioma. Quem escreve
 * `texto("calendario.maisEventos", "pt", { n: 2 })` congela aquele trecho em
 * português — a tela fica em inglês com uma frase em português no meio, e nada
 * quebra no build. Era o que a #640 achou em Calendário, Pulse, Financeiro e
 * Configurações. Para passar variável sem fixar idioma: `undefined`.
 *
 * O segundo argumento continua valendo em teste e prévia, onde renderizar um
 * idioma específico de propósito é o objetivo. Por isso o teste olha só o
 * código de produção.
 */
const RAIZ = __dirname;

/** `i18n.ts` declara a assinatura; o teste dela fica de fora. */
const PERMITIDOS = new Set(["i18n.ts"]);

function arquivosDeCodigo(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivosDeCodigo(caminho);
    return /\.(ts|tsx)$/.test(nome) && !nome.includes(".test.") && !nome.endsWith(".test-d.ts")
      ? [caminho]
      : [];
  });
}

/** `texto("chave", "pt"` — idioma literal na chamada de produção. */
const IDIOMA_FIXO = /texto\(\s*"[^"]+"\s*,\s*"(pt|en|es)"/;

describe("i18n", () => {
  it("não chama texto() com idioma fixo fora de teste", () => {
    const fixos = arquivosDeCodigo(RAIZ)
      .filter((caminho) => !PERMITIDOS.has(relative(RAIZ, caminho)))
      .flatMap((caminho) =>
        readFileSync(caminho, "utf8")
          .split("\n")
          .map((linha, i) => ({ linha: i + 1, texto: linha }))
          .filter(({ texto }) => IDIOMA_FIXO.test(texto))
          .map(({ linha, texto }) => `${relative(RAIZ, caminho)}:${linha}: ${texto.trim()}`),
      );

    expect(fixos, `idioma fixo em texto(): ${fixos.join(" | ")}`).toEqual([]);
  });
});
