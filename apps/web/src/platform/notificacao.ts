/**
 * Notificação nativa do desktop (#867).
 *
 * A central de notificações é uma tela: só existe para quem está com a janela
 * aberta. Um prazo que vence às 18h não avisa ninguém se o app está minimizado.
 * Este módulo é a única porta para o sistema operacional — a tela nunca chama o
 * plugin direto.
 *
 * Três regras que valem mais que a chamada em si:
 *
 * - **Permissão pedida uma vez**, na primeira notificação de verdade. Negada
 *   não é erro: o app segue funcionando e a central continua lá.
 * - **Silêncio respeitado**: com o modo silencioso ligado nas preferências, nada
 *   é enviado ao sistema (a central continua recebendo).
 * - **Fora do Tauri não faz nada**: no navegador (`npm run dev:mock`) não há
 *   plugin, e isso não pode virar exceção na cara de quem desenvolve.
 */

import { silencioLigado } from "./preferencias-locais";

export type EstadoDaPermissao = "concedida" | "negada" | "indisponivel";

export type Aviso = {
  titulo: string;
  corpo: string;
  /** Chamado quando a pessoa clica na notificação (leva à tela do item). */
  aoClicar?: () => void;
};

type PluginDeNotificacao = {
  isPermissionGranted: () => Promise<boolean>;
  requestPermission: () => Promise<"granted" | "denied" | "default">;
  sendNotification: (opcoes: { title: string; body: string }) => void;
};

function temCasco(): boolean {
  return Boolean((globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

/**
 * O plugin: o registrado (teste ou casco) ou, dentro do casco, o pacote de
 * verdade carregado na hora. O `import` dinâmico é de propósito — no build web
 * não existe plugin para carregar, e um `import` estático arrastaria o pacote
 * para o bundle do navegador sem necessidade.
 */
async function carregarPlugin(): Promise<PluginDeNotificacao | undefined> {
  const registrado = (globalThis as { __NOTIFICACAO__?: PluginDeNotificacao }).__NOTIFICACAO__;
  if (registrado) return registrado;
  if (!temCasco()) return undefined;
  try {
    const modulo = await import("@tauri-apps/plugin-notification");
    return modulo as unknown as PluginDeNotificacao;
  } catch {
    return undefined;
  }
}

/**
 * Permite injetar o plugin nos testes e no casco sem `import` estático — que
 * quebraria o build web, onde o pacote do plugin não tem para onde ir.
 */
export function registrarPlugin(plugin: PluginDeNotificacao | undefined): void {
  (globalThis as { __NOTIFICACAO__?: PluginDeNotificacao }).__NOTIFICACAO__ = plugin;
}

let permissaoEmCache: EstadoDaPermissao | null = null;

/** Pede a permissão na primeira vez e memoriza o resultado da sessão. */
export async function garantirPermissao(): Promise<EstadoDaPermissao> {
  if (permissaoEmCache) return permissaoEmCache;
  const plugin = await carregarPlugin();
  if (!plugin) {
    permissaoEmCache = "indisponivel";
    return permissaoEmCache;
  }
  try {
    if (await plugin.isPermissionGranted()) {
      permissaoEmCache = "concedida";
      return permissaoEmCache;
    }
    const pedida = await plugin.requestPermission();
    permissaoEmCache = pedida === "granted" ? "concedida" : "negada";
    return permissaoEmCache;
  } catch {
    // Plugin presente mas recusando (ambiente estranho, sistema sem serviço de
    // notificação): trata como indisponível, não como falha do app.
    permissaoEmCache = "indisponivel";
    return permissaoEmCache;
  }
}

/** Esquece o resultado em cache. Usado quando a pessoa muda a permissão fora do app. */
export function esquecerPermissao(): void {
  permissaoEmCache = null;
}

function modoSilencioso(): boolean {
  try {
    return silencioLigado();
  } catch {
    return false;
  }
}

/**
 * Manda a notificação ao sistema, se der.
 *
 * Devolve o que aconteceu em vez de lançar: quem chama está no meio de um fluxo
 * de dados (chegou comunicado novo, tarefa atribuída) e uma notificação negada
 * não pode derrubar esse fluxo.
 */
export async function avisar(
  aviso: Aviso,
): Promise<"enviada" | "silenciada" | "negada" | "indisponivel"> {
  if (modoSilencioso()) return "silenciada";
  const permissao = await garantirPermissao();
  if (permissao === "indisponivel") return "indisponivel";
  if (permissao === "negada") return "negada";
  const plugin = await carregarPlugin();
  if (!plugin) return "indisponivel";
  try {
    plugin.sendNotification({ title: aviso.titulo, body: aviso.corpo });
    // `aoClicar` NÃO é chamado aqui: ele é o clique na notificação, e enviar não
    // é clicar. Quem o liga é o `onAction` do plugin, na fatia que dispara os
    // avisos (#867, fatia 2).
    return "enviada";
  } catch {
    return "indisponivel";
  }
}
