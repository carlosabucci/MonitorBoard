import assert from "node:assert/strict";
import { test } from "node:test";
import {
  avisosGraves,
  contar,
  inconsistencias,
  somenteDesenvolvimento,
  tabelaMarkdown,
} from "./auditoria.mjs";

const auditoria = (crit, high, mod, low) => ({
  metadata: {
    vulnerabilities: { critical: crit, high, moderate: mod, low, total: crit + high + mod + low },
  },
});

test("conta por gravidade e soma o total", () => {
  assert.deepEqual(contar(auditoria(1, 2, 3, 4)), {
    critical: 1,
    high: 2,
    moderate: 3,
    low: 4,
    total: 10,
  });
});

test("sem relatório, tudo zero", () => {
  assert.equal(contar(null).total, 0);
});

test("desenvolvimento é o que sobra de produção", () => {
  const todos = contar(auditoria(0, 10, 16, 3));
  const producao = contar(auditoria(0, 0, 10, 0));
  assert.deepEqual(somenteDesenvolvimento(todos, producao), {
    critical: 0,
    high: 10,
    moderate: 6,
    low: 3,
    total: 19,
  });
});

test("diferença negativa não é escondida: vira inconsistência", () => {
  const todos = contar(auditoria(0, 1, 0, 0));
  const producao = contar(auditoria(0, 3, 0, 0));
  const dev = somenteDesenvolvimento(todos, producao);
  assert.equal(dev.high, -2);
  assert.deepEqual(inconsistencias([{ nome: "API", todos, producao }]), ["API"]);
  const texto = tabelaMarkdown([{ nome: "API", todos, producao, graves: [] }]);
  assert.match(texto, /Relatório inconsistente/);
  assert.match(texto, /\| API \| desenvolvimento \| 0 \| -2 \| 0 \| 0 \| -2 \|/);
});

test("aviso grave traz título e se existe correção", () => {
  const graves = avisosGraves({
    vulnerabilities: {
      lodash: { severity: "high", via: [{ title: "Prototype Pollution" }], fixAvailable: true },
      minimist: {
        severity: "critical",
        via: [{ title: "Prototype Pollution" }],
        fixAvailable: false,
      },
      picomatch: { severity: "moderate", via: [{ title: "ReDoS" }], fixAvailable: true },
    },
  });
  assert.deepEqual(graves, [
    { pacote: "lodash", gravidade: "high", titulo: "Prototype Pollution", correcao: "sim" },
    { pacote: "minimist", gravidade: "critical", titulo: "Prototype Pollution", correcao: "não" },
  ]);
});

test("tabela separa produção de desenvolvimento e lista os graves", () => {
  const texto = tabelaMarkdown([
    {
      nome: "API",
      todos: contar(auditoria(0, 10, 16, 3)),
      producao: contar(auditoria(0, 0, 10, 0)),
      graves: [
        { pacote: "lodash", gravidade: "high", titulo: "Prototype Pollution", correcao: "sim" },
      ],
    },
  ]);
  assert.match(texto, /\| pacote \| onde roda \| crítico \| alto \| moderado \| baixo \| total \|/);
  assert.match(texto, /\| API \| produção \| 0 \| 0 \| 10 \| 0 \| 10 \|/);
  assert.match(texto, /\| API \| desenvolvimento \| 0 \| 10 \| 6 \| 3 \| 19 \|/);
  assert.match(texto, /\| API \| `lodash` \| high \| sim \| Prototype Pollution \|/);
});
