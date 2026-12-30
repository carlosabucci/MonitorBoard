import assert from "node:assert/strict";
import { test } from "node:test";
import { doApp } from "./testes-relacionados.mjs";

const RAIZ = "/repo";

test("mantém o que está dentro do app, relativo a apps/web", () => {
  assert.deepEqual(
    doApp(["apps/web/src/api.ts", "apps/web/src/features/todo/todo-page.tsx"], RAIZ),
    ["src/api.ts", "src/features/todo/todo-page.tsx"],
  );
});

test("descarta o que não é do app", () => {
  assert.deepEqual(
    doApp(["server/nest-api/src/main.ts", "README.md", "apps/web/src/api.ts"], RAIZ),
    ["src/api.ts"],
  );
});

test("nada do app é lista vazia, não erro", () => {
  assert.deepEqual(doApp(["docs/architecture.md"], RAIZ), []);
});
