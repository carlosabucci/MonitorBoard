/**
 * Cache de leitura do modo offline (#866).
 *
 * A regra que evita mentira na tela: o dado guardado **nunca** aparece como se
 * fosse fresco. Quem lê recebe junto a hora em que aquilo foi buscado, e a
 * tela diz "sem conexão, dado de HH:MM".
 *
 * Onde guarda: `localStorage`, com limite declarado (não é cache infinito).
 * Se o app crescer a ponto de precisar de SQLite, esta é a única porta a
 * trocar — nada fora daqui sabe onde o cache mora.
 */

const PREFIXO = "monitorboard:cache:";
/** Teto de bytes por chave. Uma resposta maior que isso não é guardada. */
const LIMITE_BYTES = 200 * 1024;
/** Quantas chaves ficam guardadas; a mais antiga cai primeiro. */
const LIMITE_CHAVES = 24;

export type EntradaDeCache<T> = {
  /** O que a API respondeu da última vez. */
  dados: T;
  /** Quando (ISO) essa resposta chegou. É o que a tela mostra. */
  em: string;
};

type Indice = { chave: string; em: string }[];

const INDICE = `${PREFIXO}indice`;

function disponivel(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    // Modo restrito (sem armazenamento) não é erro: só não há cache.
    return false;
  }
}

function lerIndice(): Indice {
  if (!disponivel()) return [];
  try {
    const bruto = localStorage.getItem(INDICE);
    const lido = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(lido) ? lido : [];
  } catch {
    return [];
  }
}

function gravarIndice(indice: Indice): void {
  if (!disponivel()) return;
  try {
    localStorage.setItem(INDICE, JSON.stringify(indice));
  } catch {
    // Cota cheia: o índice é o primeiro a perder. O próximo `guardar` tenta
    // de novo, e um índice vazio só custa a ordem de descarte.
  }
}

/** Chaves antigas saem primeiro: o índice é a fila de descarte. */
function respeitarLimite(indice: Indice): Indice {
  const ordenado = [...indice].sort((a, b) => a.em.localeCompare(b.em));
  while (ordenado.length > LIMITE_CHAVES) {
    const velha = ordenado.shift();
    if (!velha) break;
    try {
      localStorage.removeItem(PREFIXO + velha.chave);
    } catch {
      // Sem armazenamento não há o que remover.
    }
  }
  return ordenado;
}

/** Guarda a última resposta de uma chave. Resposta grande demais é ignorada. */
export function guardarLeitura<T>(chave: string, dados: T, agora = new Date()): void {
  if (!disponivel()) return;
  const em = agora.toISOString();
  let serializado: string;
  try {
    serializado = JSON.stringify({ dados, em });
  } catch {
    return; // ciclo no objeto: não é dado de API, não vale guardar
  }
  if (serializado.length > LIMITE_BYTES) return;
  try {
    localStorage.setItem(PREFIXO + chave, serializado);
  } catch {
    return; // cota cheia: a tela segue com o dado que veio da rede
  }
  const indice = lerIndice().filter((item) => item.chave !== chave);
  indice.push({ chave, em });
  gravarIndice(respeitarLimite(indice));
}

/** O último dado conhecido da chave, com a hora — ou `null` se nunca houve. */
export function lerCache<T>(chave: string): EntradaDeCache<T> | null {
  if (!disponivel()) return null;
  try {
    const bruto = localStorage.getItem(PREFIXO + chave);
    if (!bruto) return null;
    const lido = JSON.parse(bruto) as EntradaDeCache<T>;
    if (!lido || typeof lido.em !== "string" || !("dados" in lido)) return null;
    return lido;
  } catch {
    return null;
  }
}

/** "HH:MM" no fuso de quem está lendo: é o que a tela mostra. */
export function horaDoCache(em: string): string {
  const data = new Date(em);
  if (Number.isNaN(data.getTime())) return "--:--";
  const hh = String(data.getHours()).padStart(2, "0");
  const mm = String(data.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Esquece tudo. Usado no "Sair": cache de outra pessoa não fica no aparelho. */
export function limparCache(): void {
  if (!disponivel()) return;
  for (const { chave } of lerIndice()) {
    try {
      localStorage.removeItem(PREFIXO + chave);
    } catch {
      // nada a fazer
    }
  }
  try {
    localStorage.removeItem(INDICE);
  } catch {
    // nada a fazer
  }
}
