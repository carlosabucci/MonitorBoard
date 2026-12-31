/**
 * O envelope é o mesmo da API real (`TransformInterceptor`): o app desembrulha
 * `data` em `request()` do api.ts. Se o mock responder outro formato, a tela
 * quebra de um jeito que nunca aconteceria em produção — então o formato fica
 * num lugar só.
 */
import { agora as instanteAgora } from "./agora";

export type Resposta = { status: number; body: Record<string, unknown> };

export function ok<T>(data: T, status = 200): Resposta {
  return { status, body: { success: true, timestamp: instanteAgora().toISOString(), data: data as unknown } };
}

/**
 * Erro no formato da produção.
 *
 * O Nest responde com `HttpExceptionsFilter`: o corpo é **só** `{ message }`, e
 * `{ message, errors }` quando a validação aponta campos. O corpo rico que
 * víamos antes (`statusCode`, `error`, `path`, `timestamp`) é do
 * `all-exceptions.filter.ts`, que não roda — foi medido no teste de contrato
 * Nest × Rust (#380) e virou o item 8 de `docs/contract-divergences.md`.
 *
 * O mock responde igual à produção: se uma tela depender de um campo que não
 * existe na API real, o dev quebra aqui, não em produção.
 */
export function falha(
  message: string,
  status = 400,
  errors?: { field: string; message: string }[],
): Resposta {
  return {
    status,
    body: errors && errors.length > 0 ? { message, errors } : { message },
  };
}
