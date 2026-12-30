/**
 * O transporte HTTP da API, e nada além dele.
 *
 * Este arquivo não sabe o que é uma tarefa, um projeto ou uma sessão: ele sabe
 * montar a requisição, esperar com prazo, repetir o que é seguro repetir,
 * renovar a sessão uma vez e traduzir a resposta em dado ou em `ApiError`. Quem
 * conhece as rotas é o `api.ts` do app; quem conhece o token é o `platform/`.
 */
import { ApiError, MENSAGENS, classificarErro } from "./erro";
import { caminhoLegivel, type Validador } from "./validacao";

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

/**
 * Opções de uma chamada. `esquema` é opcional de propósito: rota que ainda não
 * tem contrato validado continua funcionando como antes — migrar é incremental,
 * rota por rota, sem uma flag global que ninguém lembra de virar.
 */
export type OpcoesDaRequisicao<T = unknown> = {
  auth?: boolean;
  tempToken?: string;
  /**
   * O esquema, ou uma função que o carrega. A função existe para o Zod sair do
   * chunk inicial: ele custa ~97 kB e estourava a meta de tamanho do app (#831).
   */
  esquema?: CarregadorDeEsquema<T>;
  /**
   * Não repete esta chamada. Para escrita que a pessoa está vendo: repetir um
   * movimento de cartão por 20 s deixa a tela num estado que o servidor não
   * tem. A política global continua valendo para o resto (#890).
   */
  semRepeticao?: boolean;
  /** Prazo desta chamada, em ms. Sem ele, vale o `httpConfig.timeoutMs`. */
  prazoMs?: number;
};

/** O validador, ou como buscá-lo depois (import dinâmico). */
export type CarregadorDeEsquema<T> = Validador<T> | (() => Promise<Validador<T>>);

/**
 * Transforma o corpo da resposta no dado, validando quando há esquema.
 *
 * A validação acontece **antes** de o dado chegar à tela: um campo que a API
 * deixou de mandar vira erro explícito de contrato, com o caminho do campo, em
 * vez de `undefined` renderizado como tela vazia.
 */
async function converter<T>(json: unknown, esquema: CarregadorDeEsquema<T> | undefined, status: number): Promise<T> {
  const dado = (json as { data?: unknown })?.data !== undefined ? (json as { data: unknown }).data : json;

  if (!esquema) return dado as T;

  const validador = typeof esquema === "function" ? await esquema() : esquema;
  const resultado = validador.safeParse(dado);
  if (resultado.success) return resultado.data;

  const problemas = resultado.error.issues.slice(0, 5).map((p) => `${caminhoLegivel(p.path)}: ${p.message}`);
  const restantes = resultado.error.issues.length - problemas.length;
  throw new ApiError(
    status,
    `${MENSAGENS.contrato} ${problemas.join("; ")}${restantes > 0 ? ` (+${restantes})` : ""}`,
    undefined,
    "contrato",
  );
}

/** POST fica de fora: repetir um POST pode duplicar o efeito. */
function repetivel(method: HttpMethod): boolean {
  return method !== "POST";
}

async function esperar(tentativa: number): Promise<void> {
  const ms = httpConfig.esperaBaseMs * 2 ** tentativa;
  if (ms > 0) await new Promise((r) => setTimeout(r, ms));
}

/** fetch com prazo. Sem prazo, uma conexão pendurada deixa a tela girando para sempre. */
async function fetchComPrazo(url: string, init: RequestInit, prazoMs = httpConfig.timeoutMs): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), prazoMs);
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
    options: OpcoesDaRequisicao<T> = { auth: true },
  ): Promise<T> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (options.tempToken) headers.Authorization = `Bearer ${options.tempToken}`;
    else if (options.auth !== false) {
      const t = obterToken();
      if (t) headers.Authorization = `Bearer ${t}`;
    }

    const enviar = () =>
      fetchComPrazo(
        `${baseUrl}${path}`,
        {
          method,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
        },
        options.prazoMs,
      );

    // Repetição é política global, menos para a chamada que pediu para não
    // repetir: quem move um cartão precisa do erro, não de mais uma tentativa.
    const podeRepetir = repetivel(method) && !options.semRepeticao;

    let res: Response;
    for (let tentativa = 0; ; tentativa++) {
      try {
        res = await enviar();
      } catch (e) {
        const erro = classificarErro(e);
        // Só timeout se repete: rede caída não volta em 400 ms.
        if (erro.kind === "timeout" && podeRepetir && tentativa < httpConfig.repeticoes) {
          await esperar(tentativa);
          continue;
        }
        throw erro;
      }
      if (res.status >= 500 && podeRepetir && tentativa < httpConfig.repeticoes) {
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
        // O caminho do retry tem a mesma guarda do caminho normal: corpo que não
        // é JSON vira erro de parse nomeado, não um `SyntaxError` cru que a tela
        // não sabe mostrar.
        let rj: unknown;
        try {
          rj = await retry.json();
        } catch {
          throw new ApiError(retry.status, MENSAGENS.parse, undefined, "parse");
        }
        return await converter<T>(rj, options.esquema, retry.status);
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

    // O `json()` fica sozinho no try: se a validação de contrato corresse aqui
    // dentro, o `catch` transformaria erro de contrato em erro de parse e a tela
    // perderia a única informação que importa (qual campo veio errado).
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new ApiError(res.status, MENSAGENS.parse, undefined, "parse");
    }

    return await converter<T>(json, options.esquema, res.status);
  }

  return { request };
}
