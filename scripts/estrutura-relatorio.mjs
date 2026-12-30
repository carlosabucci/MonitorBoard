#!/usr/bin/env node
/**
 * O relatório comum aos três gates da estrutura (camadas, ADR e harness).
 *
 * Os três scripts fazem a mesma coisa depois de analisar: separar gate de
 * dívida, imprimir uma linha por regra com até cinco exemplos, e sair com
 * código 1 quando um gate está violado. Escrever isso três vezes daria três
 * jeitos de ler o mesmo resultado.
 */

/** Código de saída e as regras reprovadas: só gate conta. */
export function avaliar(regras) {
  const reprovadas = regras.filter((r) => r.gate && r.violacoes.length > 0);
  return { codigo: reprovadas.length > 0 ? 1 : 0, reprovadas };
}

const MARCA = (gate, n) => (gate ? (n === 0 ? "ok  " : "FALHA") : n === 0 ? "ok  " : "dívida");

/** Uma linha por regra, com os exemplos pedidos. */
export function formatarRegras(regras, { titulo, detalhado = false, exemplos = 5 }) {
  const linhas = [];
  let gatesOk = 0;
  let divida = 0;
  for (const regra of regras) {
    const n = regra.violacoes.length;
    if (regra.gate && n === 0) gatesOk += 1;
    if (!regra.gate) divida += n;
    linhas.push(`${MARCA(regra.gate, n)} ${regra.id} ${regra.titulo}: ${n}`);
    const mostrar = detalhado ? regra.violacoes : regra.violacoes.slice(0, exemplos);
    for (const v of mostrar) {
      linhas.push(
        `      ${v.arquivo}${v.linha ? `:${v.linha}` : ""}${v.detalhe ? ` — ${v.detalhe}` : ""}`,
      );
    }
    if (!detalhado && n > exemplos) linhas.push(`      … e mais ${n - exemplos}`);
  }
  const resumo = `${titulo}: ${gatesOk} gate(s) ok, ${divida} ocorrência(s) em regra de dívida`;
  return [resumo, ...linhas].join("\n");
}

/** A linha de saída de cada script, com o `--json` e o `--detalhado` já tratados. */
export async function rodarCli({ analisar, titulo, mensagemOk }) {
  const argumentos = process.argv.slice(2);
  const raiz = argumentos.find((a) => !a.startsWith("--")) ?? ".";
  const estrito = argumentos.includes("--estrito");
  const resultado = analisar(raiz, { estrito });
  const { codigo, reprovadas } = avaliar(resultado.regras);
  if (argumentos.includes("--json")) {
    const corpo = { regras: resultado.regras, reprovadas: reprovadas.map((r) => r.id) };
    if (resultado.app) corpo.app = resultado.app;
    console.log(JSON.stringify(corpo, null, 2));
  } else {
    console.log(
      formatarRegras(resultado.regras, { titulo, detalhado: argumentos.includes("--detalhado") }),
    );
    if (codigo !== 0) console.error(`\nreprovado: ${reprovadas.map((r) => r.id).join(", ")}`);
    else console.log(`\n${mensagemOk}`);
  }
  process.exit(codigo);
}
