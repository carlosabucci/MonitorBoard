/**
 * As partes do seed de carga que dá para provar sem banco (#832): o sorteio é
 * determinístico, a URL do banco vem do lugar certo e os argumentos são lidos
 * como o README promete.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentos, MARCA, sorteador, urlDoBanco } from "./seed.mjs";

test("o mesmo seed dá a mesma sequência", () => {
  const a = sorteador(42);
  const b = sorteador(42);
  const primeira = [a(), a(), a()];
  assert.deepEqual(primeira, [b(), b(), b()]);
});

test("semente diferente dá sequência diferente", () => {
  assert.notEqual(sorteador(1)(), sorteador(2)());
});

test("o sorteio fica entre 0 e 1", () => {
  const sortear = sorteador(7);
  for (let i = 0; i < 1000; i++) {
    const valor = sortear();
    assert.ok(valor >= 0 && valor < 1, `valor fora da faixa: ${valor}`);
  }
});

test("a URL do banco vem do ambiente quando existe", () => {
  assert.equal(urlDoBanco({ DATABASE_URL: "postgresql://a/b" }), "postgresql://a/b");
});

test("sem ambiente, a URL vem do .env da API", () => {
  const lido = urlDoBanco({}, () => 'PORT=3000\nDATABASE_URL="postgresql://x/y?schema=public"\n');
  assert.equal(lido, "postgresql://x/y?schema=public");
});

test("sem ambiente e sem a variável no .env, o erro diz o que falta", () => {
  assert.throws(() => urlDoBanco({}, () => "PORT=3000\n"), /sem DATABASE_URL/u);
});

test("os argumentos têm padrão e aceitam override", () => {
  assert.deepEqual(argumentos([]), {
    limpar: false,
    tarefas: 10_000,
    lancamentos: 5_000,
    atividade: 5_000,
    meses: 12,
    semente: 42,
  });
  const menor = argumentos(["--tarefas", "100", "--limpar"]);
  assert.equal(menor.tarefas, 100);
  assert.equal(menor.limpar, true);
});

test("a marca do dataset é o que o --limpar filtra", () => {
  assert.equal(MARCA, "perf-");
});
