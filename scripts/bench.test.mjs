/**
 * Testes do `bench.mjs` e da tabela de metas (#831).
 *
 * O que importa aqui não é a medição em si (essa depende do build), e sim a
 * regra de casa: o número que o script lê (`docs/requisitos.json`) e o número
 * que a pessoa lê (`docs/requisitos.md`) não podem divergir. Tabela e JSON
 * separados é como uma meta vira ficção em duas versões.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { avaliar, formatarBytes, hoje, medirApp } from "./bench.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const requisitos = JSON.parse(readFileSync(join(RAIZ, "docs/requisitos.json"), "utf8"));
const documento = readFileSync(join(RAIZ, "docs/requisitos.md"), "utf8");

const grupos = ["app", "appExecucao", "api"];

/** Todas as métricas, com o grupo de origem. */
const metricas = grupos.flatMap((grupo) => requisitos[grupo].map((item) => ({ ...item, grupo })));

/** Linha da tabela do markdown cujo primeiro campo é o título da métrica. */
function linhaDoDocumento(titulo) {
  const linha = documento.split("\n").find((l) => l.startsWith(`| ${titulo} |`));
  assert.ok(linha, `métrica "${titulo}" não está em docs/requisitos.md`);
  return linha.split("|").slice(1, -1).map((c) => c.trim());
}

/**
 * Número de uma célula. Célula com o valor exato entre parênteses
 * (`900 kB (900000 B)`) usa o exato; sem parênteses, o primeiro número.
 */
function numeroDaCelula(celula) {
  if (celula.startsWith("não medido")) return null;
  const exato = celula.match(/\((\d+)\s*(?:B|ms|MB|%)\)/);
  const bruto = exato ? exato[1] : (celula.match(/[\d.,]+/) ?? [])[0];
  assert.ok(bruto !== undefined, `célula sem número: "${celula}"`);
  return Number(String(bruto).replace(/\./g, "").replace(",", "."));
}

test("cada métrica do JSON está no documento, com a mesma meta", () => {
  for (const m of metricas) {
    const [, meta] = linhaDoDocumento(m.titulo);
    assert.equal(numeroDaCelula(meta), m.meta, `meta divergente em "${m.titulo}"`);
  }
});

test("o medido do documento é o medido do JSON", () => {
  for (const m of metricas) {
    const [, , medido] = linhaDoDocumento(m.titulo);
    assert.equal(numeroDaCelula(medido), m.medido ?? null, `medido divergente em "${m.titulo}"`);
  }
});

test("toda métrica diz como se mede", () => {
  for (const m of metricas) assert.ok(m.comoMedir && m.comoMedir.length > 10, `"${m.titulo}" sem comoMedir`);
});

test("formatarBytes usa base 1000, como o vite", () => {
  assert.equal(formatarBytes(999), "999 B");
  assert.equal(formatarBytes(1000), "1.0 kB".replace(".", ","));
  assert.equal(formatarBytes(769658), "769,7 kB");
  assert.equal(formatarBytes(1_500_000), "1,50 MB");
});

test("avaliar marca estouro só quando existe medida", () => {
  const semMedida = avaliar(requisitos, null);
  assert.equal(semMedida.length, requisitos.app.length);
  assert.ok(semMedida.every((l) => l.medido === null && l.estourou === false));

  const estourado = avaliar(requisitos, { "bundle-js": 1, "bundle-css": 1, "maior-chunk": 999_999_999 });
  assert.equal(estourado.filter((l) => l.estourou).length, 1);
});

test("medirApp devolve null quando não há build", () => {
  assert.equal(medirApp(join(RAIZ, "nao-existe/dist")), null);
});

test("hoje é data em UTC", () => {
  assert.equal(hoje(new Date("2026-12-30T23:30:00-03:00")), "2026-12-31");
});
