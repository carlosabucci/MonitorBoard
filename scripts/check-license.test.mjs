/**
 * O gate da licença (#168).
 *
 * O script confere os metadados de licença de todo manifesto do repositório e é
 * o único guarda dessa regra — mas não tinha teste. Um gate sem teste pode
 * virar verde vazio: bastava a varredura não achar manifesto nenhum para ele
 * imprimir "ok (0 Cargo.toml, 0 package.json)" e sair com sucesso. Este arquivo
 * prende os dois lados: o que tem de reprovar e o que tem de passar.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { relatar, verificarLicenca } from "./check-license.mjs";

const TEXTO_DA_LICENCA = "Licença MonitorBoard\n\nTodos os direitos reservados.\n";

/** Monta uma árvore de mentira: { "caminho/arquivo": "conteúdo" }. */
function arvore(arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), "licenca-"));
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    const alvo = join(raiz, caminho);
    mkdirSync(join(alvo, ".."), { recursive: true });
    writeFileSync(alvo, conteudo);
  }
  return raiz;
}

function conferir(arquivos) {
  const raiz = arvore(arquivos);
  try {
    return verificarLicenca(raiz);
  } finally {
    rmSync(raiz, { recursive: true, force: true });
  }
}

const CARGO_DO_WORKSPACE = '[workspace]\nmembers = ["app"]\n\n[workspace.package]\nlicense-file = "LICENSE"\n';

test("repositório com os metadados certos passa", () => {
  const resultado = conferir({
    LICENSE: TEXTO_DA_LICENCA,
    "Cargo.toml": CARGO_DO_WORKSPACE,
    "app/Cargo.toml": '[package]\nname = "app"\nlicense-file.workspace = true\n',
    "app/package.json": JSON.stringify({ name: "app", license: "SEE LICENSE IN LICENSE" }),
  });

  assert.deepEqual(resultado.violacoes, []);
  assert.equal(resultado.crates, 2);
  assert.equal(resultado.pacotes, 1);
  assert.equal(relatar(resultado), 0);
});

test("árvore sem manifesto nenhum reprova: varredura vazia não é repositório limpo", () => {
  const resultado = conferir({ LICENSE: TEXTO_DA_LICENCA, "docs/leiame.md": "# nada aqui" });

  assert.equal(resultado.violacoes.length, 1);
  assert.match(resultado.violacoes[0], /nenhum manifesto encontrado/);
  assert.equal(relatar(resultado), 1);
});

test("package.json com licença declarada à mão reprova", () => {
  const resultado = conferir({
    LICENSE: TEXTO_DA_LICENCA,
    "app/package.json": JSON.stringify({ name: "app", license: "MIT" }),
  });

  assert.equal(resultado.violacoes.length, 1);
  assert.match(resultado.violacoes[0], /use "SEE LICENSE IN LICENSE"/);
});

test("Cargo.toml apontando para arquivo que não existe reprova", () => {
  const resultado = conferir({
    LICENSE: TEXTO_DA_LICENCA,
    "app/Cargo.toml": '[package]\nname = "app"\nlicense-file = "../nao-existe"\n',
  });

  assert.equal(resultado.violacoes.length, 1);
  assert.match(resultado.violacoes[0], /que não existe/);
});

test("Cargo.toml com license declarado à mão reprova, mesmo com license-file certo", () => {
  const resultado = conferir({
    LICENSE: TEXTO_DA_LICENCA,
    "app/Cargo.toml": '[package]\nname = "app"\nlicense = "MIT"\nlicense-file = "../LICENSE"\n',
  });

  assert.equal(resultado.violacoes.length, 1);
  assert.match(resultado.violacoes[0], /declara license = "MIT"/);
});

test("license-file herdado do workspace reprova quando o workspace não declara", () => {
  const resultado = conferir({
    LICENSE: TEXTO_DA_LICENCA,
    "Cargo.toml": '[workspace]\nmembers = ["app"]\n',
    "app/Cargo.toml": '[package]\nname = "app"\nlicense-file.workspace = true\n',
  });

  assert.equal(resultado.violacoes.length, 1);
  assert.match(resultado.violacoes[0], /o workspace não declara/);
});

test("LICENSE com texto de MIT reprova", () => {
  const resultado = conferir({
    LICENSE: "MIT License\n\nPermission is hereby granted, free of charge, to any person...\n",
    "app/package.json": JSON.stringify({ name: "app", license: "SEE LICENSE IN LICENSE" }),
  });

  // Duas violações de propósito: o texto é MIT e, sendo MIT, também não tem o
  // título canônico. O gate tem de dizer as duas.
  assert.equal(resultado.violacoes.length, 2);
  assert.ok(resultado.violacoes.some((v) => /texto de licença MIT/.test(v)));
  assert.ok(resultado.violacoes.some((v) => /texto canônico/.test(v)));
});
