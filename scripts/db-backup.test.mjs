/**
 * Backup e restauração (#198): o que dá para testar sem banco é a decisão — carimbo, argumentos e
 * a recusa em restaurar sem confirmação.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  argumentosDoDump,
  carimbo,
  lerArgumentos,
  mascararUrl,
  separarCredenciais,
  sha256DeArquivo,
} from "./db-backup.mjs";
import { argumentosDoRestore, hashConfere, lerArgumentos as lerArgumentosRestore } from "./db-restore.mjs";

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

test("separarCredenciais tira a senha da URL para ela ir por PGPASSWORD", () => {
  const { urlSemSenha, senha } = separarCredenciais("postgresql://app:segredo@db.exemplo.com:5432/monitorboard");

  assert.equal(urlSemSenha, "postgresql://app@db.exemplo.com:5432/monitorboard");
  assert.equal(senha, "segredo");
});

test("separarCredenciais não inventa senha quando a URL não tem", () => {
  const { urlSemSenha, senha } = separarCredenciais("postgresql://app@db.exemplo.com:5432/monitorboard");

  assert.equal(urlSemSenha, "postgresql://app@db.exemplo.com:5432/monitorboard");
  assert.equal(senha, null);
});

test("sha256DeArquivo lê o arquivo em fluxo e bate com o hash conhecido", async () => {
  // mkdtemp cria diretório com nome imprevisível e permissão fechada: nome previsível em /tmp é
  // justamente o que permite a outra conta da máquina plantar um arquivo no lugar do nosso.
  const pasta = mkdtempSync(join(tmpdir(), "backup-teste-"));
  const caminho = join(pasta, "dump");
  writeFileSync(caminho, "conteudo de teste");

  try {
    const calculado = await sha256DeArquivo(caminho);

    assert.equal(calculado.length, 64);
    assert.equal(calculado, createHash("sha256").update("conteudo de teste").digest("hex"));
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test("restauração recusa hash diferente e aceita o igual", () => {
  assert.equal(hashConfere("abc123", "abc123"), true);
  assert.equal(hashConfere("ABC123", "abc123"), true);
  assert.equal(hashConfere("abc123", "def456"), false);
  assert.equal(hashConfere("", "def456"), true); // sem --sha256 não há o que conferir
});
