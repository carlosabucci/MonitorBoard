/**
 * Atalhos globais do casco (#868): o que a pessoa escolhe, e como isso chega
 * ao sistema.
 *
 * Duas metades, de propósito:
 *
 * - **A preferência** mora no navegador (`localStorage`), como idioma e tema,
 *   para a tela abrir já com o valor certo.
 * - **O registro** é do casco: quem sabe se a combinação está livre é o sistema
 *   operacional, não o app. Por isso a troca é um `invoke`, e o erro de conflito
 *   vem de lá — inventar um "está livre" no front seria mentira.
 */

/** Os três papéis com atalho global. O papel é o que diz o que a combinação faz. */
export const PAPEIS = ["alternar-janela", "nova-tarefa", "paleta"] as const;
export type Papel = (typeof PAPEIS)[number];

export const ATALHOS_PADRAO: Record<Papel, string> = {
  "alternar-janela": "CmdOrCtrl+Shift+M",
  "nova-tarefa": "CmdOrCtrl+Shift+N",
  paleta: "CmdOrCtrl+Shift+K",
};

const CHAVE = "inserth:atalhos";

function lerTodos(): Partial<Record<Papel, string>> {
  try {
    const bruto = localStorage.getItem(CHAVE);
    const lido = bruto ? JSON.parse(bruto) : {};
    return lido && typeof lido === "object" ? (lido as Partial<Record<Papel, string>>) : {};
  } catch {
    return {};
  }
}

/** O atalho daquele papel: o escolhido, ou o padrão. */
export function atalhoSalvo(papel: Papel): string {
  const guardado = lerTodos()[papel];
  return typeof guardado === "string" && guardado.trim() ? guardado : ATALHOS_PADRAO[papel];
}

/** Grava a escolha. Falha de armazenamento não pode derrubar a tela. */
export function guardarAtalho(papel: Papel, atalho: string): void {
  try {
    const todos = lerTodos();
    todos[papel] = atalho;
    localStorage.setItem(CHAVE, JSON.stringify(todos));
  } catch {
    // Sem armazenamento, a escolha vale só até fechar o app.
  }
}

/** Esquece a escolha e volta ao padrão. */
export function esquecerAtalho(papel: Papel): void {
  try {
    const todos = lerTodos();
    delete todos[papel];
    localStorage.setItem(CHAVE, JSON.stringify(todos));
  } catch {
    // nada a fazer
  }
}

const TECLAS_ESPECIAIS: Record<string, string> = {
  " ": "Space",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Escape: "Esc",
  Enter: "Enter",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
};

/**
 * Tecla + modificadores do evento → atalho no formato que o casco entende.
 *
 * Devolve `null` quando ainda não é um atalho: só modificador pressionado, ou
 * tecla sem nenhum modificador (uma tecla solta roubaria o sistema inteiro).
 * É função pura porque é a parte que erra fácil e a que dá para testar sem
 * navegador de verdade.
 */
export function atalhoDoEvento(evento: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}): string | null {
  const modificadores: string[] = [];
  if (evento.ctrlKey || evento.metaKey) modificadores.push("CmdOrCtrl");
  if (evento.altKey) modificadores.push("Alt");
  if (evento.shiftKey) modificadores.push("Shift");

  const modificadorPuro = ["Control", "Meta", "Alt", "Shift", "OS"].includes(evento.key);
  if (modificadorPuro) return null;

  const tecla = TECLAS_ESPECIAIS[evento.key] ?? evento.key.toUpperCase();
  if (!tecla) return null;

  // Sem modificador não é atalho global: a tecla sozinha é do sistema.
  if (modificadores.length === 0) return null;

  return [...modificadores, tecla].join("+");
}

/** "CmdOrCtrl+Shift+M" → "Ctrl + Shift + M", para a tela mostrar. */
export function descreverAtalho(atalho: string, noMac = false): string {
  const partes = atalho.split("+").map((parte) => {
    const limpa = parte.trim();
    if (limpa === "CmdOrCtrl") return noMac ? "⌘" : "Ctrl";
    if (limpa === "Super") return "Super";
    return limpa;
  });
  return partes.join(" + ");
}

/** Se dois papéis estão usando o mesmo atalho — o conflito que dá para ver antes de tentar. */
export function papeisEmConflito(atalho: string, papelAtual: Papel): Papel[] {
  return PAPEIS.filter((papel) => papel !== papelAtual && atalhoSalvo(papel) === atalho);
}

/**
 * Pede ao casco para trocar o atalho. Fora do Tauri devolve `{ ok: false }` com
 * o motivo, em vez de lançar: a tela mostra o aviso e segue.
 */
export async function trocarNoCasco(
  papel: Papel,
  antigo: string,
  novo: string,
): Promise<{ ok: true } | { ok: false; motivo: string }> {
  const internos = (globalThis as { __TAURI_INTERNALS__?: { invoke?: unknown } }).__TAURI_INTERNALS__;
  if (!internos || typeof internos.invoke !== "function") {
    return { ok: false, motivo: "Atalho global só existe no app instalado." };
  }
  try {
    await (internos.invoke as (cmd: string, args: unknown) => Promise<unknown>)("trocar_atalho", {
      papel,
      antigo,
      novo,
    });
    return { ok: true };
  } catch (erro) {
    return { ok: false, motivo: erro instanceof Error ? erro.message : String(erro) };
  }
}

/**
 * Aplica um atalho novo do jeito seguro: **registra no casco primeiro, grava
 * depois**.
 *
 * A ordem não é detalhe. Gravando antes, uma combinação que o sistema já tomou
 * deixa a pessoa com uma preferência que não funciona: ela reabre o app, o
 * atalho não responde, e o padrão que funcionava já foi perdido. Registrando
 * primeiro, a preferência só muda quando o sistema aceitou.
 */
export async function aplicarAtalho(
  papel: Papel,
  novo: string,
): Promise<{ ok: true; antigo: string } | { ok: false; motivo: string }> {
  const antigo = atalhoSalvo(papel);
  if (antigo === novo) return { ok: true, antigo };
  const resultado = await trocarNoCasco(papel, antigo, novo);
  if (!resultado.ok) return resultado;
  guardarAtalho(papel, novo);
  return { ok: true, antigo };
}
