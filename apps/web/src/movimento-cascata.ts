/**
 * Apoio dos testes de movimento: lê a duração real do token e o último atraso
 * real do CSS, em vez de repetir números.
 *
 * Um teste que diz "200 + 240 ≤ 700" só prova que quem escreveu sabia somar. O
 * que interessa é que o CSS da tela e o token do ui-kit, juntos, caibam no
 * orçamento — e que ninguém mude um sem o outro.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const BASE_DO_KIT = join(__dirname, "../../../packages/ui-kit/src/base.css");

/** Duração de um token de movimento do ui-kit, em ms. */
export function duracaoDoToken(nome: string): number {
  const css = readFileSync(BASE_DO_KIT, "utf8");
  const achado = css.match(new RegExp(`${nome}:\\s*(\\d+)ms`));
  if (!achado) throw new Error(`token ${nome} não encontrado em base.css`);
  return Number(achado[1]);
}

/** O maior `animation-delay` declarado na folha, em ms. */
export function maiorAtraso(css: string): number {
  const atrasos = [...css.matchAll(/animation-delay:\s*(\d+)ms/g)].map((m) => Number(m[1]));
  if (atrasos.length === 0) throw new Error("a folha não declara animation-delay");
  return Math.max(...atrasos);
}

/** Orçamento de entrada de uma tela, do design-system. */
export const ORCAMENTO_DE_ENTRADA = 700;
