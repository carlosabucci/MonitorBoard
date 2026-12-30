import assert from "node:assert/strict";
import { test } from "node:test";
import { validar } from "./check-commit-msg.mjs";

test("aceita o formato do projeto", () => {
  assert.deepEqual(validar("🐛 fix(api): o prazo chega em ISO"), []);
  assert.deepEqual(validar("📝 docs(arquitetura): diagrama C4 do sistema"), []);
  assert.deepEqual(validar("🧪 test: cobre o importador de CSV"), []);
});

test("recusa cabeçalho fora do formato", () => {
  assert.equal(validar("ajustes").length, 1);
  assert.equal(validar("fix: sem gitmoji").length, 1);
});

test("recusa gitmoji e tipo que não são do projeto", () => {
  assert.match(validar("🍕 feat(app): pizza")[0], /Gitmoji/);
  assert.match(validar("✨ wip(app): algo aqui")[0], /Tipo/);
});

test("recusa descrição curta e cabeçalho longo", () => {
  assert.match(validar("✨ feat(app): ok")[0], /descrição/);
  assert.match(validar(`✨ feat(app): ${"a".repeat(120)}`)[0], /100 caracteres/);
});

test("recusa co-autoria de ferramenta", () => {
  const mensagem = "✨ feat(app): cria a paleta\n\nCo-authored-by: Ferramenta <x@y>";
  assert.match(validar(mensagem).join(" "), /co-autoria/);
});

test("merge e revert passam sem checagem", () => {
  assert.deepEqual(validar("Merge branch 'main' into feat/x"), []);
  assert.deepEqual(validar('Revert "✨ feat(app): cria a paleta"'), []);
});
