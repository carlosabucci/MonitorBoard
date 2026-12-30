/**
 * Regras do changelog: o título do squash merge é a única fonte, então o
 * parser precisa aguentar emoji, escopo, `!` de breaking change e o número do PR.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { agrupar, formatar, lerTitulo } from "./changelog.mjs";

test("lê tipo, escopo e número do PR", () => {
  assert.deepEqual(lerTitulo("✨ feat(app): erros de rede tipados (#358)"), {
    tipo: "feat", escopo: "app", texto: "erros de rede tipados", pr: "358",
  });
});

test("título sem escopo e sem PR", () => {
  assert.deepEqual(lerTitulo("📝 docs: runbook de deploy"), {
    tipo: "docs", escopo: null, texto: "runbook de deploy", pr: null,
  });
});

test("breaking change com ! continua sendo lido", () => {
  const item = lerTitulo("💥 feat(api)!: remove rota antiga (#99)");
  assert.equal(item.tipo, "feat");
  assert.equal(item.texto, "remove rota antiga");
});

test("tipo fora da lista fica de fora, sem quebrar", () => {
  const { grupos, ignorados } = agrupar(["✨ feat(app): entra (#1)", "Merge branch 'x'", "wip"]);
  assert.equal(grupos.get("feat").length, 1);
  assert.equal(ignorados.length, 2);
});

test("saída agrupa por seção, na ordem das seções", () => {
  const texto = formatar({
    versao: "1.1.0", data: "2026-12-28",
    titulos: ["📝 docs: runbook (#360)", "✨ feat(app): erros tipados (#358)", "🧪 test(app): permissões (#357)"],
  });
  assert.match(texto, /^## 1\.1\.0 — 2026-12-28/);
  assert.ok(texto.indexOf("### Novidades") < texto.indexOf("### Testes"));
  assert.ok(texto.indexOf("### Testes") < texto.indexOf("### Documentação"));
  assert.match(texto, /- \*\*app:\*\* erros tipados \(\[#358\]\(https:\/\/github\.com\/carlosabucci\/MonitorBoard\/pull\/358\)\)/);
});

test("Dependabot fica em seção própria, separado da manutenção", () => {
  const texto = formatar({
    versao: "1.2.0",
    data: "2026-12-30",
    titulos: [
      "✨ feat(app): tela nova (#1)",
      "⬆️ chore(deps): Bump glob and @nestjs/cli in /server/nest-api (#336)",
      "🔧 chore(ci): passo de lint (#2)",
    ],
  });
  assert.match(texto, /### Dependências\n\n- \*\*deps:\*\* Bump glob/);
  assert.match(texto, /### Manutenção\n\n- \*\*ci:\*\* passo de lint/);
  // A ordem importa: dependência é o último bloco, depois de manutenção.
  assert.ok(texto.indexOf("### Dependências") > texto.indexOf("### Manutenção"));
});

test("Dependabot de desenvolvimento também entra em Dependências", () => {
  // `deps-dev` é o escopo que o Dependabot usa para devDependencies (#736).
  const texto = formatar({
    versao: "1.2.0",
    data: "2026-12-30",
    titulos: [
      "✨ feat(app): tela nova (#1)",
      "⬆️ chore(deps-dev): Bump vite from 5 to 6 (#337)",
    ],
  });
  assert.match(texto, /### Dependências\n\n- \*\*deps-dev:\*\* Bump vite/);
  assert.doesNotMatch(texto, /### Manutenção/);
});
