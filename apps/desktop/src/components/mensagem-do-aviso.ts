import type { ApiErrorKind } from "../api";
import { texto } from "@monitorboard/i18n";

/**
 * A mensagem do aviso quando mais de uma busca falhou.
 *
 * Antes o aviso escolhia a primeira falha e escondia a segunda: com o
 * calendário offline e a caixa de entrada em 500, a pessoa via só "sem
 * conexão" e ia conferir o roteador à toa. Regra: se todas as falhas são do
 * mesmo tipo, usa a mensagem daquele tipo; se são de tipos diferentes, usa a
 * genérica, que é a única verdadeira para o conjunto.
 */
export function mensagemDoAviso(tipos: (ApiErrorKind | null)[]): string | null {
  const falhas = tipos.filter((t): t is ApiErrorKind => t !== null);
  if (falhas.length === 0) return null;
  const todasIguais = falhas.every((t) => t === falhas[0]);
  const tipo = todasIguais ? falhas[0] : "http";
  if (tipo === "offline") return texto("comum.semConexao");
  if (tipo === "timeout") return texto("comum.apiLenta");
  return texto("comum.apiIndisponivel");
}
