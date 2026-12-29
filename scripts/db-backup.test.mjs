/**
 * Backup e restauração (#198): o que dá para testar sem banco é a decisão — carimbo, argumentos e
 * a recusa em restaurar sem confirmação.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentosDoDump, carimbo, lerArgumentos, mascararUrl } from "./db-backup.mjs";
import { argumentosDoRestore, lerArgumentos as lerArgumentosRestore } from "./db-restore.mjs";

test("carimbo é UTC com dois dígitos por campo", () => {
  assert.equal(carimbo(new Date("2026-12-29T21:10:05Z")), "20261229-211005");
  assert.equal(carimbo(new Date("2026-01-02T03:04:05Z")), "20260102-030405");
});

test("mascararUrl esconde a senha e mantém o resto", () => {
  assert.equal(
    mascararUrl("postgresql://app:segredo@db.exemplo.com:5432/monitorboard"),
    "postgresql://app:***@db.exemplo.com:5432/monitorboard",
  );
});

test("sem argumento, sai a pasta padrão e a URL do ambiente", () => {
  const args = lerArgumentos([], { DATABASE_URL: "postgresql://u:p@localhost/db" });

  assert.deepEqual(args, { saida: "backups", url: "postgresql://u:p@localhost/db", seco: false });
});

test("--saida e --dry-run são lidos", () => {
  const args = lerArgumentos(["--saida", "/tmp/bk", "--dry-run"], {});

  assert.equal(args.saida, "/tmp/bk");
  assert.equal(args.seco, true);
});

test("argumento desconhecido falha em vez de ser ignorado", () => {
  assert.throws(() => lerArgumentos(["--saidaa", "/tmp"], {}), /argumento desconhecido/);
});

test("o dump sai em formato custom, sem dono e sem privilégio", () => {
  const args = argumentosDoDump("postgresql://u:p@host/db", "/tmp/x.dump");

  assert.ok(args.includes("--format=custom"));
  assert.ok(args.includes("--no-owner"));
  assert.ok(args.includes("--no-privileges"));
  assert.equal(args.at(-1), "postgresql://u:p@host/db");
});

test("restauração só age com --confirmar", () => {
  assert.equal(lerArgumentosRestore(["backups/x.dump"], {}).confirmar, false);
  assert.equal(lerArgumentosRestore(["backups/x.dump", "--confirmar"], {}).confirmar, true);
});

test("--limpar vira --clean --if-exists, antes do arquivo", () => {
  const args = argumentosDoRestore("postgresql://u:p@host/db", "x.dump", true);

  assert.ok(args.includes("--clean"));
  assert.ok(args.includes("--if-exists"));
  assert.equal(args.at(-1), "x.dump");
});
