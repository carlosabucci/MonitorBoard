import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { formatar, varrer } from "./i18n-scan.mjs";

/**
 * O script é gate do CI, então ele mesmo precisa de teste: um scanner que não
 * acha nada por engano aprova o repositório inteiro em silêncio.
 */

const APP = path.resolve(import.meta.dirname, "..");

function comArquivos(arquivos, executar) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-scan-"));
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    fs.writeFileSync(path.join(raiz, nome), conteudo);
  }
  try {
    return executar(raiz);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
}

test("acha texto solto no JSX e atributo escrito na mão", () => {
  const achados = comArquivos(
    {
      "Tela.tsx": [
        "export function Tela() {",
        "  return (",
        "    <div>",
        "      <span>Salvar</span>",
        '      <button aria-label="Fechar"><i /></button>',
        "      <input placeholder=\"Buscar pessoa\" />",
        '      <span>{texto("tarefas.titulo")}</span>',
        "      <span>·</span>",
        "    </div>",
        "  );",
        "}",
      ].join("\n"),
    },
    (raiz) => varrer(raiz),
  );

  assert.deepEqual(
    achados.map((a) => [a.tipo, a.texto]),
    [
      ["texto", "Salvar"],
      ["aria-label", "Fechar"],
      ["placeholder", "Buscar pessoa"],
    ],
  );
});

test("ignora teste, tela legada e arquivo sem JSX", () => {
  const achados = comArquivos(
    {
      "Tela.test.tsx": 'export const a = <span>Salvar</span>;',
      "PageVelha.tsx": 'export const a = <span>Salvar</span>;',
      "i18n.ts": 'export const a = "Salvar";',
    },
    (raiz) => varrer(raiz),
  );

  assert.deepEqual(achados, []);
});

test("o app não tem texto de interface fora do dicionário", () => {
  const achados = varrer(path.join(APP, "src"));
  assert.deepEqual(formatar(achados, APP), [], "texto de interface fora do dicionário");
});
