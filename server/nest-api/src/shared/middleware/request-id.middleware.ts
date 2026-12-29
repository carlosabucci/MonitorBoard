import { randomUUID } from 'node:crypto';
import { runWithRequestId } from '../context/request-context';

/** Tamanho máximo aceito de um id recebido de fora: cabeçalho não é lugar de payload. */
const TAMANHO_MAXIMO = 128;

/**
 * Aceita só o que é seguro em cabeçalho: id de fora pode vir com quebra de linha, e quebra de linha
 * em cabeçalho é como se injeta resposta.
 */
export function sanitizarRequestId(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor.replace(/[^A-Za-z0-9._:-]/g, '').slice(0, TAMANHO_MAXIMO);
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
