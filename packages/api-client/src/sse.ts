/**
 * O canal de eventos da API — SSE por `fetch`, e não por `EventSource`.
 *
 * `EventSource` não aceita cabeçalho, e a alternativa comum é pôr o access token
 * na URL (`/events?token=...`): token de 15 minutos em log de proxy, em histórico
 * e no log do próprio servidor. Aqui a conexão usa `Authorization: Bearer` como
 * qualquer outra requisição (ADR 0016, #861).
 *
 * O que o pacote sabe: falar SSE, reconectar com backoff, lembrar do último
 * `id:` para o `Last-Event-ID` e dizer em que estado a conexão está. O que ele
 * **não** sabe: qual é a base, onde o token mora e o que fazer com cada evento —
 * isso é do `platform/` e do `useAutoSync`.
 */

export type EventoDoStream = {
  /** O `id:` do frame. É o que volta no `Last-Event-ID` na reconexão. */
  id?: string;
  /** O `event:` do frame (`tasks.changed`, `notifications.changed`, ...). */
  tipo: string;
  /** O JSON do `data:`, já decodificado. `undefined` quando não é JSON válido. */
  dados: unknown;
};

export type EstadoDoStream = "conectado" | "reconectando" | "parado";

export type OpcoesDoStream = {
  baseUrl: string;
  obterToken: () => string | null;
  /** Renova o access token quando a conexão leva 401. Sem isto, 401 encerra. */
  renovarToken?: () => Promise<string>;
  onEvento: (evento: EventoDoStream) => void;
  onEstado?: (estado: EstadoDoStream) => void;
  /** Injetável para o teste não esperar 30 s de verdade. */
  esperar?: (ms: number) => Promise<void>;
  /** Injetável pelo mesmo motivo: o teste serve o stream de um `Response` falso. */
  buscar?: typeof fetch;
};

export type Stream = { fechar: () => void };

/** Backoff da reconexão: dobra até 30 s. */
export const BACKOFF_MS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];

/**
 * Um frame SSE é um bloco de linhas `campo: valor` terminado por linha em branco.
 * `data:` pode aparecer mais de uma vez e as partes se juntam com `\n`.
 */
export function interpretarBloco(
  bloco: string,
): { id?: string; tipo: string; dados: string; retry?: number } | null {
  let id: string | undefined;
  let tipo = "message";
  let retry: number | undefined;
  const dados: string[] = [];
  let temCampo = false;

  for (const linha of bloco.split(/\r?\n/)) {
    if (!linha || linha.startsWith(":")) continue;
    const doisPontos = linha.indexOf(":");
    const campo = doisPontos === -1 ? linha : linha.slice(0, doisPontos);
    let valor = doisPontos === -1 ? "" : linha.slice(doisPontos + 1);
    if (valor.startsWith(" ")) valor = valor.slice(1);

    if (campo === "id") { id = valor; temCampo = true; }
    else if (campo === "event") { tipo = valor; temCampo = true; }
    else if (campo === "data") { dados.push(valor); temCampo = true; }
    else if (campo === "retry") {
      const ms = Number(valor);
      if (Number.isFinite(ms) && ms > 0) retry = ms;
      temCampo = true;
    }
  }

  if (!temCampo) return null;
  return { id, tipo, dados: dados.join("\n"), retry };
}

function comoJson(texto: string): unknown {
  if (!texto) return undefined;
  try {
    return JSON.parse(texto);
  } catch {
    // Frame que não é JSON não pode derrubar o stream: o app perde uma
    // atualização e o próximo evento conserta.
    return undefined;
  }
}

/**
 * Abre o stream e mantém a conexão até `fechar()`.
 *
 * O estado é o que o app usa para decidir entre viver de evento e cair no poll:
 * `conectado` só depois de a resposta abrir com 200, `reconectando` enquanto
 * tenta de novo, `parado` quando não há mais o que tentar (401/403 sem renovação,
 * ou `fechar()`).
 */
export function abrirStreamSse(opcoes: OpcoesDoStream): Stream {
  const buscar = opcoes.buscar ?? fetch;
  const esperar = opcoes.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const controlador = new AbortController();

  let fechado = false;
  let ultimoId: string | undefined;
  let retryServidor: number | undefined;
  let tentativa = 0;

  const mudarEstado = (estado: EstadoDoStream) => opcoes.onEstado?.(estado);

  /** `false` quando não há mais o que tentar: sessão inválida ou sem token. */
  async function conectar(): Promise<boolean> {
    const token = opcoes.obterToken();
    if (!token) return false;

    const cabecalhos: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: "text/event-stream",
    };
    if (ultimoId) cabecalhos["Last-Event-ID"] = ultimoId;

    const resposta = await buscar(`${opcoes.baseUrl}/events`, {
      method: "GET",
      headers: cabecalhos,
      signal: controlador.signal,
    });

    if (resposta.status === 401 && opcoes.renovarToken) {
      const novo = await opcoes.renovarToken();
      if (novo) return conectar();
    }

    // Sessão inválida não é problema de rede: reconectar em laço só gera 401 em série.
    if (resposta.status === 401 || resposta.status === 403) return false;

    if (!resposta.ok || !resposta.body) throw new Error(`SSE respondeu ${resposta.status}`);

    tentativa = 0;
    mudarEstado("conectado");

    const leitor = resposta.body.getReader();
    const decodificador = new TextDecoder();
    let buffer = "";

    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      buffer += decodificador.decode(value, { stream: true });

      let corte = buffer.search(/\r?\n\r?\n/);
      while (corte !== -1) {
        const bloco = buffer.slice(0, corte);
        buffer = buffer.slice(corte + (buffer[corte] === "\r" ? 4 : 2));

        const frame = interpretarBloco(bloco);
        if (frame) {
          if (frame.id) ultimoId = frame.id;
          if (frame.retry) retryServidor = frame.retry;
          const dados = comoJson(frame.dados);

          // `ping` é batida de vida, não mudança: não acorda a tela.
          if (frame.tipo !== "ping") {
            opcoes.onEvento({ id: frame.id, tipo: frame.tipo, dados });
          }
        }

        corte = buffer.search(/\r?\n\r?\n/);
      }
    }

    // O servidor encerrou o corpo (deploy, proxy, timeout): reconecta.
    return true;
  }

  async function laco(): Promise<void> {
    while (!fechado) {
      let tentarDeNovo = true;
      try {
        tentarDeNovo = await conectar();
      } catch {
        tentarDeNovo = true;
      }

      if (fechado) return;
      if (!tentarDeNovo) {
        mudarEstado("parado");
        return;
      }

      mudarEstado("reconectando");
      const espera = retryServidor ?? BACKOFF_MS[Math.min(tentativa, BACKOFF_MS.length - 1)];
      tentativa += 1;
      await esperar(espera);
    }
  }

  void laco();

  return {
    fechar: () => {
      if (fechado) return;
      fechado = true;
      controlador.abort();
      mudarEstado("parado");
    },
  };
}
