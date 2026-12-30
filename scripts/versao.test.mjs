/**
 * A versão única (#875): propagação, bump e o gate que compara os arquivos.
 *
 * O teste monta uma árvore de mentira com o mesmo formato dos arquivos reais —
 * inclusive um lock com versão de dependência parecida com a do projeto, que é
 * o caso em que uma troca descuidada estraga o lock inteiro sem ninguém ver.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { conferir } from "./check-versao.mjs";
import {
  ALVOS,
  aplicar,
  divergentes,
  inserirNoChangelog,
  lerVersao,
  proxima,
  versoesAtuais,
} from "./versao.mjs";

/** Uma árvore com os seis arquivos que carregam a versão, no formato de verdade. */
function arvore({ raiz = "3.1.0", api = "1.0.0", casco = "1.0.1" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "versao-"));
  const escrever = (caminho, texto) => {
    mkdirSync(dirname(join(dir, caminho)), { recursive: true });
    writeFileSync(join(dir, caminho), texto);
  };
  escrever(
    "package.json",
    `{\n  "name": "monitorboard",\n  "version": "${raiz}",\n  "private": true\n}\n`,
  );
  escrever(
    "package-lock.json",
    `{\n  "name": "monitorboard",\n  "version": "${raiz}",\n  "lockfileVersion": 3,\n  "packages": {\n    "": {\n      "name": "monitorboard",\n      "version": "${raiz}",\n      "devDependencies": {\n        "lefthook": "^2.3.3"\n      }\n    },\n    "node_modules/lefthook": {\n      "version": "${raiz}",\n      "resolved": "https://registry.npmjs.org/lefthook/-/lefthook-2.3.3.tgz"\n    }\n  }\n}\n`,
  );
  for (const pasta of ["apps/web", "apps/desktop"]) {
    escrever(`${pasta}/package.json`, `{\n  "name": "${pasta}",\n  "version": "${raiz}"\n}\n`);
    escrever(
      `${pasta}/package-lock.json`,
      `{\n  "name": "${pasta}",\n  "version": "${raiz}",\n  "packages": {\n    "": {\n      "name": "${pasta}",\n      "version": "${raiz}"\n    }\n  }\n}\n`,
    );
  }
  escrever(
    "server/nest-api/package.json",
    `{\n  "name": "monitorboard-backend",\n  "version": "${api}",\n  "private": true\n}\n`,
  );
  escrever(
    "server/nest-api/package-lock.json",
    `{\n  "name": "monitorboard-backend",\n  "version": "${api}",\n  "packages": {\n    "": {\n      "name": "monitorboard-backend",\n      "version": "${api}"\n    }\n  }\n}\n`,
  );
  escrever(
    "apps/desktop/bundle/tauri.conf.json",
    `{\n  "productName": "MonitorBoard",\n  "version": "${casco}",\n  "identifier": "com.inserth.monitorboard"\n}\n`,
  );
  escrever(
    "apps/desktop/bundle/Cargo.toml",
    `[package]\nname = "monitorboard"\nversion = "${casco}"\nedition = "2021"\n\n[dependencies]\nserde = { version = "1" }\n`,
  );
  escrever(
    "apps/desktop/Cargo.lock",
    `[[package]]\nname = "monitorboard"\nversion = "${casco}"\ndependencies = [\n "serde",\n]\n\n[[package]]\nname = "monitorboard-domain"\nversion = "0.1.0"\n`,
  );
  return dir;
}

const ler = (dir, caminho) => readFileSync(join(dir, caminho), "utf8");

test("a versão que vale é a da raiz", () => {
  assert.equal(lerVersao(arvore({ raiz: "4.2.1" })), "4.2.1");
});

test("bump sobe só a casa pedida", () => {
  assert.equal(proxima("3.1.0", "patch"), "3.1.1");
  assert.equal(proxima("3.1.0", "minor"), "3.2.0");
  assert.equal(proxima("3.1.0", "major"), "4.0.0");
  assert.equal(proxima("3.1.9", "patch"), "3.1.10");
});

test("bump recusa tipo desconhecido e versão fora do semver", () => {
  assert.throws(() => proxima("3.1.0", "enorme"), /patch, minor nem major/u);
  assert.throws(() => proxima("3.1", "patch"), /x\.y\.z/u);
});

test("propaga a versão para os seis arquivos", () => {
  const dir = arvore();
  const mudancas = aplicar("3.2.0", { raiz: dir });
  assert.equal(mudancas.length, ALVOS.length);
  assert.deepEqual(divergentes(dir), []);
  for (const { arquivo } of ALVOS) {
    assert.ok(ler(dir, arquivo).includes("3.2.0"), `${arquivo} ficou na versão antiga`);
  }
  assert.equal(lerVersao(dir), "3.2.0");
});

test("a versão de dependência no lock não é tocada", () => {
  const dir = arvore();
  aplicar("3.2.0", { raiz: dir });
  const lock = ler(dir, "package-lock.json");
  // A dependência tinha a mesma string da versão do projeto: se a troca fosse
  // global, ela teria virado 3.2.0 também.
  assert.match(lock, /"node_modules\/lefthook": \{\n {6}"version": "3\.1\.0"/u);
});

test("--seco não escreve nada", () => {
  const dir = arvore();
  aplicar("9.9.9", { raiz: dir, escrever: false });
  assert.equal(lerVersao(dir), "3.1.0");
  assert.match(ler(dir, "apps/desktop/bundle/tauri.conf.json"), /"version": "1\.0\.1"/u);
});

test("arquivo que perdeu o padrão para a propagação em vez de escrever metade", () => {
  const dir = arvore();
  writeFileSync(
    join(dir, "apps/desktop/bundle/tauri.conf.json"),
    `{\n  "productName": "MonitorBoard"\n}\n`,
  );
  assert.throws(() => aplicar("3.2.0", { raiz: dir }), /não casou/u);
});

test("divergência é encontrada e nomeada", () => {
  const dir = arvore({ raiz: "3.1.0", api: "1.0.0", casco: "1.0.1" });
  const fora = divergentes(dir).map(({ arquivo }) => arquivo);
  assert.deepEqual(fora, [
    "server/nest-api/package.json",
    "server/nest-api/package-lock.json",
    "apps/desktop/bundle/tauri.conf.json",
    "apps/desktop/bundle/Cargo.toml",
    "apps/desktop/Cargo.lock",
  ]);
  const resultado = conferir(dir);
  assert.equal(resultado.esperada, "3.1.0");
  assert.equal(resultado.fora.length, 5);
  assert.equal(resultado.arquivos.length, ALVOS.length);
});

test("árvore alinhada passa sem divergência", () => {
  const dir = arvore({ raiz: "3.1.0", api: "3.1.0", casco: "3.1.0" });
  assert.deepEqual(divergentes(dir), []);
  assert.deepEqual(
    versoesAtuais(dir).map(({ versao }) => versao),
    Array(ALVOS.length).fill("3.1.0"),
  );
});

test("a seção nova do changelog entra no topo, com um cabeçalho só", () => {
  const atual = "# Changelog\n\nIntrodução.\n\n## 3.1.0 — 2026-12-28\n\n- antiga\n";
  const novo = inserirNoChangelog(atual, "## 3.2.0 — 2026-12-30\n\n- nova\n");
  assert.ok(novo.startsWith("# Changelog\n"));
  assert.ok(novo.indexOf("## 3.2.0") < novo.indexOf("## 3.1.0"));
  assert.equal(novo.match(/# Changelog/gu).length, 1);
  assert.match(novo, /- antiga\n$/u);
});

test("changelog inexistente nasce com o cabeçalho", () => {
  const novo = inserirNoChangelog("", "## 3.2.0 — 2026-12-30\n\n- nova\n");
  assert.ok(novo.startsWith("# Changelog\n"));
  assert.ok(novo.includes("## 3.2.0"));
});
