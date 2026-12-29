import { randomUUID } from 'node:crypto';
import { runWithRequestId } from '../context/request-context';

/** Tamanho máximo aceito de um id recebido de fora: cabeçalho não é lugar de payload. */
const TAMANHO_MAXIMO = 128;

/** Tamanho mínimo: id de um caractere não correlaciona nada e é o que se usa para "fixar" o id. */
const TAMANHO_MINIMO = 8;

/** Alfabeto seguro em cabeçalho e em log: nada de espaço, quebra de linha ou aspas. */
const ALFABETO = /^[A-Za-z0-9._:-]+$/;

/**
 * Decide se o id que veio de fora pode ser usado como id da requisição.
 *
 * O id **não é credencial**: aceitar o do chamador é justamente o que liga a chamada do app à linha
 * de log da API. Mas aceitar qualquer coisa é dar ao chamador o poder de escolher a chave do log —
 * um id de um caractere, ou repetido em todas as requisições, embaralha a correlação em vez de
 * ajudar. Então: alfabeto seguro, entre 8 e 128 caracteres; fora disso, a API gera o seu.
 */
export function sanitizarRequestId(valor: unknown): string {
  if (typeof valor !== 'string') return '';

  const candidato = valor.trim();
  if (candidato.length < TAMANHO_MINIMO || candidato.length > TAMANHO_MAXIMO) return '';
  if (!ALFABETO.test(candidato)) return '';

  return candidato;
}

/**
 * Propaga o `X-Request-ID` (#192): usa o que o chamador mandou, ou gera um, devolve no cabeçalho da
 * resposta e abre o contexto da requisição com ele.
 *
 * O app Tauri e o proxy do provedor já mandam `X-Request-ID` às vezes; reaproveitar o id de quem
 * chamou é o que permite juntar a chamada do app com a linha de log da API.
 */
export function requestIdMiddleware(request: any, response: any, next: () => void): void {
  const recebido = sanitizarRequestId(request.headers?.['x-request-id']);
  const requestId = recebido || randomUUID();

  request.requestId = requestId;
  response.setHeader('X-Request-ID', requestId);

  runWithRequestId(requestId, next);
}
