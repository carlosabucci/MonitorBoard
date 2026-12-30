/**
 * Fila de escrita do modo offline (#866).
 *
 * Sem rede, uma escrita não pode simplesmente falhar e sumir: ela é guardada
 * com a operação, o corpo e uma **chave de idempotência**, e reenviada quando a
 * rede volta — na ordem em que a pessoa fez, uma vez só.
 *
 * Conflito tem regra explícita: **o servidor ganha**. Se o registro mudou lá
 * depois da nossa última leitura, a operação local é descartada e o descarte é
 * registrado com o motivo, para a tela poder dizer o que não entrou. Nada é
 * sobrescrito calado.
 */

const CHAVE_FILA = "monitorboard:fila-offline";
const CHAVE_DESCARTES = "monitorboard:fila-offline:descartes";
/** Teto de operações guardadas: fila que cresce sem fim é bug, não recurso. */
export const LIMITE_FILA = 50;

export type Operacao =
  | "criar"
  | "editar"
  | "mover"
  | "excluir";

export type ItemDaFila = {
  /** Identidade local da operação; é também a chave de idempotência enviada. */
  id: string;
  operacao: Operacao;
  metodo: "POST" | "PATCH" | "DELETE";
  caminho: string;
  corpo?: unknown;
  /** Quando a pessoa fez a operação (ISO). A ordem da fila é por aqui. */
  em: string;
  /** Quantas vezes já tentamos. Serve para desistir de uma operação teimosa. */
  tentativas: number;
};

export type Descarte = {
  item: ItemDaFila;
  motivo: "conflito" | "invalida" | "tentativas";
  detalhe: string;
  em: string;
};

function disponivel(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function ler<T>(chave: string): T[] {
  if (!disponivel()) return [];
  try {
    const bruto = localStorage.getItem(chave);
    const lido = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lido) ? (lido as T[]) : [];
  } catch {
    return [];
  }
}

function gravar<T>(chave: string, valor: T[]): void {
  if (!disponivel()) return;
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // Cota cheia: a operação não entra na fila. Quem chamou recebe `false` e
    // pode avisar; guardar pela metade seria pior.
  }
}

/** Identidade da operação. `crypto.randomUUID` quando existe; senão, o par
 *  tempo+aleatório, que basta para não colidir dentro de um aparelho. */
export function novaChave(): string {
  const cripto = globalThis.crypto;
  if (cripto && typeof cripto.randomUUID === "function") return cripto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** A fila inteira, na ordem em que as operações foram feitas. */
export function listarFila(): ItemDaFila[] {
  return ler<ItemDaFila>(CHAVE_FILA).sort((a, b) => a.em.localeCompare(b.em));
}

export function tamanhoDaFila(): number {
  return ler<ItemDaFila>(CHAVE_FILA).length;
}

/**
 * Guarda uma operação para reenviar depois.
 *
 * Devolve `false` quando não foi possível guardar (sem armazenamento ou fila
 * cheia) — aí quem chamou precisa dizer na hora que a escrita não foi feita,
 * em vez de deixar a pessoa acreditar que ficou para depois.
 */
export function enfileirar(entrada: {
  operacao: Operacao;
  metodo: ItemDaFila["metodo"];
  caminho: string;
  corpo?: unknown;
  agora?: Date;
}): ItemDaFila | null {
  const fila = ler<ItemDaFila>(CHAVE_FILA);
  if (fila.length >= LIMITE_FILA) return null;
  const item: ItemDaFila = {
    id: novaChave(),
    operacao: entrada.operacao,
    metodo: entrada.metodo,
    caminho: entrada.caminho,
    corpo: entrada.corpo,
    em: (entrada.agora ?? new Date()).toISOString(),
    tentativas: 0,
  };
  gravar(CHAVE_FILA, [...fila, item]);
  // Reler é a única prova de que gravou: `localStorage` pode recusar calado.
  return listarFila().some((guardado) => guardado.id === item.id) ? item : null;
}

export function removerDaFila(id: string): void {
  gravar(
    CHAVE_FILA,
    ler<ItemDaFila>(CHAVE_FILA).filter((item) => item.id !== id),
  );
}

export function listarDescartes(): Descarte[] {
  return ler<Descarte>(CHAVE_DESCARTES);
}

export function limparDescartes(): void {
  gravar<Descarte>(CHAVE_DESCARTES, []);
}

function registrarDescarte(descarte: Descarte): void {
  gravar(CHAVE_DESCARTES, [...ler<Descarte>(CHAVE_DESCARTES), descarte]);
}

/** Esquece a fila e os descartes. Usado no "Sair" e na troca de conta. */
export function limparFila(): void {
  gravar<ItemDaFila>(CHAVE_FILA, []);
  gravar<Descarte>(CHAVE_DESCARTES, []);
}

/** O que o envio devolveu, na linguagem que a fila entende. */
export type ResultadoDoEnvio =
  | { tipo: "ok" }
  | { tipo: "conflito"; detalhe: string }
  | { tipo: "invalida"; detalhe: string }
  | { tipo: "offline" };

export type Enviar = (item: ItemDaFila) => Promise<ResultadoDoEnvio>;

export type ResultadoDaSincronizacao = {
  enviadas: number;
  descartadas: Descarte[];
  /** Parou porque a rede caiu de novo: o resto continua na fila. */
  parouOffline: boolean;
};

/**
 * Reenvia a fila em ordem.
 *
 * Para na primeira falha de rede (não adianta tentar a próxima sem conexão) e
 * segue nas outras: conflito e operação inválida viram descarte registrado, e
 * a fila anda — senão uma operação teimosa trava todas as seguintes.
 */
export async function sincronizarFila(
  enviar: Enviar,
  agora: () => Date = () => new Date(),
): Promise<ResultadoDaSincronizacao> {
  const resultado: ResultadoDaSincronizacao = {
    enviadas: 0,
    descartadas: [],
    parouOffline: false,
  };
  for (const item of listarFila()) {
    const resposta = await enviar(item);
    if (resposta.tipo === "ok") {
      removerDaFila(item.id);
      resultado.enviadas += 1;
      continue;
    }
    if (resposta.tipo === "offline") {
      resultado.parouOffline = true;
      break;
    }
    const descarte: Descarte = {
      item,
      motivo: resposta.tipo,
      detalhe: resposta.detalhe,
      em: agora().toISOString(),
    };
    registrarDescarte(descarte);
    removerDaFila(item.id);
    resultado.descartadas.push(descarte);
  }
  return resultado;
}
