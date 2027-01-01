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
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import {
  avaliar,
  bytesDeTexto,
  compararComUltimo,
  formatarBytes,
  hoje,
  lerUltimoRelatorio,
  medirApp,
  MARGEM_CRESCIMENTO,
} from "./bench.mjs";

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

test("o dia é o do projeto, não o do runner", () => {
  // 00:07 UTC do dia 31 ainda é dia 30 em São Paulo: o CI rodando à noite não
  // pode achar que virou o dia e comparar a medida de hoje com ela mesma.
  assert.equal(hoje(new Date("2026-12-31T00:07:00Z")), "2026-12-30");
  assert.equal(hoje(new Date("2026-12-31T03:00:00Z")), "2026-12-31");
  assert.equal(hoje(new Date("2026-12-30T12:00:00Z")), "2026-12-30");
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

test("hoje é o dia do projeto, não o do runner", () => {
  // O runner do CI roda em UTC. Às 23:30 de São Paulo já é o dia seguinte em
  // UTC — e o gate tratava a medida da noite como se fosse a de "ontem",
  // comparando o app com ele mesmo e reprovando todo PR feito à noite.
  assert.equal(hoje(new Date("2026-12-30T23:30:00-03:00")), "2026-12-30");
  assert.equal(hoje(new Date("2026-12-31T00:07:00Z")), "2026-12-30");
  assert.equal(hoje(new Date("2026-12-31T03:00:00Z")), "2026-12-31");
});

test("bytesDeTexto é o inverso do formatarBytes", () => {
  assert.equal(bytesDeTexto("999 B"), 999);
  assert.equal(bytesDeTexto("1,0 kB"), 1000);
  assert.equal(bytesDeTexto("769,7 kB"), 769_700);
  assert.equal(bytesDeTexto("1,50 MB"), 1_500_000);
  assert.equal(bytesDeTexto("não medido"), null);
  assert.equal(bytesDeTexto("—"), null);
});

test("lerUltimoRelatorio pega o anterior mais recente, nunca o de hoje", () => {
  const dir = mkdtempSync(join(tmpdir(), "bench-"));
  try {
    writeFileSync(join(dir, "app-2026-12-01.md"), "| Bundle JS | 520,0 kB | 500,0 kB | ok |\n");
    writeFileSync(join(dir, "app-2026-12-20.md"), "| Bundle JS | 520,0 kB | 505,0 kB | ok |\n");
    writeFileSync(join(dir, "app-2026-12-30.md"), "| Bundle JS | 520,0 kB | 1,0 MB | **estourou** |\n");

    const ultimo = lerUltimoRelatorio(dir, "2026-12-30");
    assert.equal(ultimo.data, "2026-12-20");
    assert.equal(ultimo.medidas["Bundle JS"], 505_000);

    assert.equal(lerUltimoRelatorio(dir, "2026-12-01"), null);
    assert.equal(lerUltimoRelatorio(join(dir, "nao-existe"), "2026-12-30"), null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("compararComUltimo só acusa crescimento acima da margem", () => {
  const ultimo = { data: "2026-12-20", medidas: { "Bundle JS": 500_000, "Bundle CSS": 50_000 } };
  const linhas = [
    { titulo: "Bundle JS", medido: 504_000 }, // +4 kB: abaixo de 2% e abaixo de 10 kB
    { titulo: "Bundle CSS", medido: 60_000 }, // +10 kB: passa dos dois
    { titulo: "Maior chunk", medido: 1 }, // não estava no relatório antigo
    { titulo: "Sem medida", medido: null },
  ];

  const comparacao = compararComUltimo(linhas, ultimo);
  assert.equal(comparacao.length, 2);
  const js = comparacao.find((c) => c.titulo === "Bundle JS");
  const css = comparacao.find((c) => c.titulo === "Bundle CSS");
  assert.equal(js.cresceu, false);
  assert.equal(js.limite, Math.max(1000, Math.round(500_000 * MARGEM_CRESCIMENTO)));
  assert.equal(css.cresceu, true);
  assert.equal(css.diferenca, 10_000);

  assert.deepEqual(compararComUltimo(linhas, null), []);
});

test("a margem é pequena o bastante para pegar regressão de 1% numa meta de 900 kB", () => {
  // O caso real da #806: 4,1 kB a mais num bundle de ~900 kB passa da margem?
  // Não — e é de propósito: quem pega isso é a meta, não a margem. A margem
  // existe para o número registrado não envelhecer em silêncio.
  // A exceção de um dia (#900) põe a margem em 7%: 63 kB numa meta de 900 kB.
  // Volta a 18_000 (2%) junto com a reversão da margem, amanhã.
  assert.equal(Math.round(900_000 * MARGEM_CRESCIMENTO), 63_000);
  // E a exceção não pode virar porta aberta: acima de 10% a margem deixa de
  // distinguir crescimento de propósito de regressão, e aí o número registrado
  // envelhece em silêncio — que é justamente o que ela existe para impedir.
  assert.ok(MARGEM_CRESCIMENTO <= 0.1, "margem acima de 10% não pega mais regressão");
});
