/**
 * O canal de eventos no app: a base da API, o token da sessão e a renovação.
 *
 * O pacote `@monitorboard/api-client` sabe falar SSE; o que ele não pode saber é
 * onde a API mora neste ambiente e onde o token está guardado — é a mesma
 * divisão do `http.ts` (ADR 0009). A autenticação vai por cabeçalho, como em
 * qualquer requisição: token na URL vazaria em log de proxy (ADR 0016, #861).
 */
import { abrirStreamSse } from "@monitorboard/api-client";
import type { EstadoDoStream, EventoDoStream, Stream } from "@monitorboard/api-client";
import { BASE_URL, MODO_DEMONSTRACAO, renovarToken, TokenStore } from "./http";

export type OpcoesDosEventos = {
  onEvento: (evento: EventoDoStream) => void;
  onEstado?: (estado: EstadoDoStream) => void;
};

/** Abre o stream de eventos da sessão. Quem chama fecha no `return` do efeito. */
export function abrirEventos({ onEvento, onEstado }: OpcoesDosEventos): Stream {
  // Na demonstração quem responde é o dev server, que não tem `/events`: abrir
  // a conexão só geraria 404 em laço. A demonstração vive do poll, como antes.
  if (MODO_DEMONSTRACAO) {
    onEstado?.("parado");
    return { fechar: () => undefined };
  }

  return abrirStreamSse({
    baseUrl: BASE_URL,
    obterToken: () => TokenStore.getAccess(),
    renovarToken,
    onEvento,
    onEstado,
  });
}
