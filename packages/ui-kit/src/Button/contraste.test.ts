/**
 * Contraste dos tokens que o Button consome, nos dois temas.
 *
 * O texto da primária e do perigo é branco (claro) ou tinta escura (escuro),
 * sobre o próprio fundo do botão. O par não pode cair abaixo de 4,5:1, e o anel
 * de foco não pode cair abaixo de 3:1 contra a superfície — é o mínimo de WCAG
 * para indicador de foco.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const BASE = readFileSync(join(__dirname, "../base.css"), "utf8");

function bloco(tema: "claro" | "escuro"): string {
  const inicio =
    tema === "claro" ? BASE.indexOf(":root {") : BASE.indexOf('[data-mb-tema="escuro"] {');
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

describe("contraste do Button", () => {
  for (const tema of ["claro", "escuro"] as const) {
    it(`${tema}: o texto da primária passa AA sobre o fundo dela`, () => {
      const razaoTom = razao(
        token(tema, "--mb-btn-primaria-texto"),
        token(tema, "--mb-btn-primaria-borda"),
      );
      expect(razaoTom, `primária no ${tema}: ${razaoTom.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    });

    it(`${tema}: o texto do perigo passa AA sobre o vermelho`, () => {
      const razaoTom = razao(
        token(tema, "--mb-btn-perigo-texto"),
        token(tema, "--mb-btn-perigo-fundo"),
      );
      expect(razaoTom, `perigo no ${tema}: ${razaoTom.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    });

    it(`${tema}: o anel de foco tem 3:1 contra a superfície`, () => {
      const razaoTom = razao(token(tema, "--mb-accent"), token(tema, "--mb-surface"));
      expect(razaoTom, `foco no ${tema}: ${razaoTom.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
    });
  }
});
