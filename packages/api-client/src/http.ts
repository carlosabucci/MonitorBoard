/**
 * O transporte HTTP da API, e nada além dele.
 *
 * Este arquivo não sabe o que é uma tarefa, um projeto ou uma sessão: ele sabe
 * montar a requisição, esperar com prazo, repetir o que é seguro repetir,
 * renovar a sessão uma vez e traduzir a resposta em dado ou em `ApiError`. Quem
 * conhece as rotas é o `api.ts` do app; quem conhece o token é o `platform/`.
 */
import { ApiError, MENSAGENS, classificarErro } from "./erro";

export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

/**
 * Ajustes do cliente. Exportado para o teste encurtar o prazo e o backoff sem
 * esperar 10 s por caso.
 */
export const httpConfig = {
  /** Prazo por tentativa. Uma API que responde em 5 s ainda cabe: aparece esqueleto, não erro. */
  timeoutMs: 10_000,
  /** Repetições automáticas — só em timeout e 5xx, e nunca em POST. */
  repeticoes: 2,
  /** Espera antes de repetir: 400 ms, depois 800 ms. */
  esperaBaseMs: 400,
};

/** Corpo de erro que a API devolve: mensagem direta ou aninhada em `data`. */
type ErroDeCampo = { field: string; message: string };

type ErroDaApi = {
  message?: string;
  errors?: ErroDeCampo[];
  data?: { message?: string; errors?: ErroDeCampo[] };
};

/** O que o cliente precisa do app: de onde falar, com que token e como renovar. */
export type OpcoesDoCliente = {
  baseUrl: string;
  obterToken: () => string | null;
  renovarToken: () => Promise<string>;
};

export type OpcoesDaRequisicao = { auth?: boolean; tempToken?: string };

/** POST fica de fora: repetir um POST pode duplicar o efeito. */
function repetivel(method: HttpMethod): boolean {
  return method !== "POST";
}

async function esperar(tentativa: number): Promise<void> {
  const ms = httpConfig.esperaBaseMs * 2 ** tentativa;
  if (ms > 0) await new Promise((r) => setTimeout(r, ms));
}

/** fetch com prazo. Sem prazo, uma conexão pendurada deixa a tela girando para sempre. */
async function fetchComPrazo(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), httpConfig.timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (e) {
    if ((e as { name?: string })?.name === "AbortError") {
      throw new ApiError(0, MENSAGENS.timeout, undefined, "timeout");
    }
    throw new ApiError(0, MENSAGENS.offline, undefined, "offline");
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Um cliente para uma API: `request` com prazo, repetição e uma renovação de
 * sessão por vez (as outras chamadas esperam na fila e refazem com o token novo).
 */
export function criarCliente({ baseUrl, obterToken, renovarToken }: OpcoesDoCliente) {
  let renovando = false;
  let fila: Array<(token: string) => void> = [];

  function liberarFila(token: string) {
    for (const cb of fila) cb(token);
    fila = [];
  }

  async function request<T>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    options: OpcoesDaRequisicao = { auth: true },
  ): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (options.tempToken) headers.Authorization = `Bearer ${options.tempToken}`;
    else if (options.auth !== false) {
      const t = obterToken();
      if (t) headers.Authorization = `Bearer ${t}`;
    }

    const enviar = () =>
      fetchComPrazo(`${baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

    let res: Response;
    for (let tentativa = 0; ; tentativa++) {
      try {
        res = await enviar();
      } catch (e) {
        const erro = classificarErro(e);
        // Só timeout se repete: rede caída não volta em 400 ms.
        if (erro.kind === "timeout" && repetivel(method) && tentativa < httpConfig.repeticoes) {
          await esperar(tentativa);
          continue;
        }
        throw erro;
      }
      if (res.status >= 500 && repetivel(method) && tentativa < httpConfig.repeticoes) {
        await esperar(tentativa);
        continue;
      }
      break;
    }

    if (res.status === 401 && options.auth !== false && !options.tempToken) {
      if (renovando) {
        await new Promise<string>((resolve, reject) => {
          fila.push(resolve);
          setTimeout(() => reject(new Error("Timeout no refresh")), 10_000);
        });
        return request<T>(method, path, body, options);
      }
      renovando = true;
      try {
        const novoToken = await renovarToken();
        liberarFila(novoToken);
        headers.Authorization = `Bearer ${novoToken}`;
        const retry = await fetchComPrazo(`${baseUrl}${path}`, {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        if (!retry.ok) {
          const err = (await retry.json().catch(() => ({}))) as ErroDaApi;
          throw new ApiError(retry.status, err.message ?? "Erro na requisição");
        }
        const rj = await retry.json();
        return (rj?.data !== undefined ? rj.data : rj) as T;
      } finally {
        renovando = false;
      }
    }

    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as ErroDaApi;
      throw new ApiError(
        res.status,
        p.message ?? p.data?.message ?? "Erro na requisição",
        p.errors ?? p.data?.errors,
      );
    }
    if (res.status === 204) return undefined as T;
    try {
      const json = await res.json();
      return (json?.data !== undefined ? json.data : json) as T;
    } catch {
      throw new ApiError(res.status, MENSAGENS.parse, undefined, "parse");
    }
  }

  return { request };
}
