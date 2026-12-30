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
export function mensagemDoAviso(tipos: (ApiErrorKind | null)[], conteudoMantido = false): string | null {
  const falhas = tipos.filter((t): t is ApiErrorKind => t !== null);
  if (falhas.length === 0) return null;
  const todasIguais = falhas.every((t) => t === falhas[0]);
  const tipo = todasIguais ? falhas[0] : "http";

  const primeira =
    tipo === "offline" ? texto("comum.semConexao")
    : tipo === "timeout" ? texto("comum.apiLenta")
    : texto("comum.apiIndisponivel");

  // A segunda frase só entra quando ela é verdade: numa tela que não tinha
  // conteúdo, prometer que "o que estava na tela continua aí" é mentira (#169).
  return conteudoMantido ? `${primeira} ${texto("comum.aviso.conteudoMantido")}` : primeira;
}
