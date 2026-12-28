/**
 * O envelope é o mesmo da API real (`TransformInterceptor`): o app desembrulha
 * `data` em `request()` do api.ts. Se o mock responder outro formato, a tela
 * quebra de um jeito que nunca aconteceria em produção — então o formato fica
 * num lugar só.
 */
export type Resposta = { status: number; body: Record<string, unknown> };

export function ok<T>(data: T, status = 200): Resposta {
  return { status, body: { success: true, timestamp: new Date().toISOString(), data: data as unknown } };
}

export function falha(message: string, status = 400): Resposta {
  return {
    status,
    body: {
      success: false,
      statusCode: status,
      error: status === 401 ? "Unauthorized" : status === 404 ? "Not Found" : "Bad Request",
      message,
      path: "",
      timestamp: new Date().toISOString(),
    },
  };
}
