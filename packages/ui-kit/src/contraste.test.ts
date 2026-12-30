/**
 * Contraste dos tokens do kit (#172).
 *
 * O painel tem a varredura própria em `scripts/contraste.mjs`, que lê
 * `casca.css`. Os tokens do kit (`--mb-*`) não passavam por cálculo nenhum: dois
 * pares reprovavam AA e ninguém via — o texto fraco de 11,5–12px no tema claro
 * (3,45:1) e o vermelho de alerta no tema escuro (3,94:1).
 *
 * Aqui os dois pares que existem de verdade na tela são medidos nos dois temas,
 * pela fórmula do WCAG, e o teste reprova abaixo de 4,5:1.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const BASE = readFileSync(join(__dirname, "base.css"), "utf8");

/** Bloco de tokens de um tema: `:root` é o claro, `[data-mb-tema="escuro"]` o escuro. */
function bloco(tema: "claro" | "escuro"): string {
  const inicio = tema === "claro" ? BASE.indexOf(":root {") : BASE.indexOf('[data-mb-tema="escuro"] {');
  const fim = BASE.indexOf("}", inicio);
  return BASE.slice(inicio, fim);
}

function token(tema: "claro" | "escuro", nome: string): string {
  const achado = bloco(tema).match(new RegExp(`${nome}:\\s*(#[0-9a-fA-F]{6})`));
  if (!achado) throw new Error(`token ${nome} sem valor hexadecimal em ${tema}`);
  return achado[1];
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const canal = parseInt(hex.slice(i, i + 2), 16) / 255;
    return canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function razao(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

const MINIMO_TEXTO = 4.5;

describe("contraste dos tokens do kit", () => {
  for (const tema of ["claro", "escuro"] as const) {
    it(`${tema}: texto fraco sobre a superfície passa AA`, () => {
      const razaoTom = razao(token(tema, "--mb-text-3"), token(tema, "--mb-surface"));
      expect(razaoTom, `--mb-text-3 no ${tema}: ${razaoTom.toFixed(2)}:1`).toBeGreaterThanOrEqual(MINIMO_TEXTO);
    });

    it(`${tema}: vermelho de alerta sobre a superfície passa AA`, () => {
      const razaoTom = razao(token(tema, "--mb-danger"), token(tema, "--mb-surface"));
      expect(razaoTom, `--mb-danger no ${tema}: ${razaoTom.toFixed(2)}:1`).toBeGreaterThanOrEqual(MINIMO_TEXTO);
    });
  }

/**
 * O shimmer é decorativo (o leitor de tela não lê a barra), então não entra em
 * AA — mas ele precisa ser VISTO. No tema claro a barra usava `--mb-surface-2`
 * (#f7f7f7 sobre branco) e sumia. Aqui os dois tons próprios são medidos contra
 * a superfície e entre si, nos dois temas.
 */
describe("shimmer visível nos dois temas", () => {
  for (const tema of ["claro", "escuro"] as const) {
    it(`base e brilho se destacam da superfície no tema ${tema}`, () => {
      const base = token(tema, "--mb-shimmer-base");
      const brilho = token(tema, "--mb-shimmer-brilho");
      const superficie = token(tema, "--mb-surface");
      expect(razao(base, superficie)).toBeGreaterThan(1.12);
      expect(razao(brilho, base)).toBeGreaterThan(1.05);
    });
  }
});
});
