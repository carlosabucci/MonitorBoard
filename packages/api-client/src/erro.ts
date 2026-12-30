/**
 * O erro do cliente HTTP, tipado pelo que a tela precisa decidir.
 *
 * Antes, toda falha virava a mesma coisa num `catch {}`: a tela não tinha como
 * distinguir rede caída de servidor fora de responder, nem sabia se valia
 * repetir. `kind` é o que permite escolher a mensagem e o botão.
 */

export type ApiErrorKind = "offline" | "timeout" | "http" | "parse";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: { field: string; message: string }[],
    public readonly kind: ApiErrorKind = "http",
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** O que mostrar para quem está usando o app: o campo primeiro, a mensagem depois. */
  get userMessage(): string {
    return this.errors?.length ? this.errors.map((e) => e.message).join(". ") : this.message;
  }

  /** Vale repetir: resposta que não veio a tempo, ou servidor instável. */
  get podeRepetir(): boolean {
    return this.kind === "timeout" || (this.kind === "http" && this.status >= 500);
  }
}

/** Qualquer coisa jogada num `catch` vira ApiError, para a tela poder olhar `kind`. */
export function classificarErro(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  const mensagem = e instanceof Error && e.message ? e.message : "Erro inesperado";
  return new ApiError(0, mensagem, undefined, "http");
}

/** As três mensagens de falha que não vêm da API, porque a API não respondeu. */
export const MENSAGENS = {
  offline: "Sem conexão com a internet. Verifique sua rede.",
  timeout: "A API demorou demais para responder.",
  parse: "Resposta inesperada do servidor.",
} as const;
