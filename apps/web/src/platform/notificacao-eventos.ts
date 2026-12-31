/**
 * Notificação da central → aviso nativo (#867, fatia 2).
 *
 * A central de notificações já sabe o que aconteceu; o que faltava era levar
 * isso ao sistema operacional e, no clique, abrir a tela certa. Este módulo é a
 * tradução: pega a notificação que a API devolve e diz **o que** mostrar e
 * **para onde** ir.
 *
 * Função pura de propósito: é a parte que erra fácil (tipo desconhecido, link
 * vindo de fora) e a única que dá para testar sem navegador nem sistema.
 */

import type { Notification } from "../../api-esquemas";

/** Chaves de tela que o app conhece. O nome é o mesmo de `PageKey` no `App`. */
export type Destino =
  | "overview"
  | "todo"
  | "projects"
  | "calendar"
  | "feedback"
  | "inbox"
  | "notifications";

/**
 * Tipo da notificação → tela.
 *
 * O `link` que a API manda ganha quando existe (é o caminho exato do item);
 * este mapa é o plano B para notificação antiga, gravada antes do `link`.
 */
const TELA_DO_TIPO: Record<string, Destino> = {
  task: "todo",
  project: "projects",
  calendar: "calendar",
  mention: "feedback",
  message: "inbox",
  approval: "notifications",
  alert: "notifications",
  system: "notifications",
};

/** `/projetos` → `projects`. Aceita o caminho em português do seed. */
const TELA_DO_CAMINHO: Record<string, Destino> = {
  "/": "overview",
  "/painel": "overview",
  "/tarefas": "todo",
  "/projetos": "projects",
  "/calendario": "calendar",
  "/feedback": "feedback",
  "/mensagens": "inbox",
  "/notificacoes": "notifications",
};

/**
 * Para onde ir ao clicar. Sempre devolve uma tela: notificação sem destino
 * conhecido abre a central, que é onde a pessoa vê tudo.
 */
export function destinoDaNotificacao(notificacao: {
  type?: string | null;
  link?: string | null;
}): Destino {
  const caminho = notificacao.link?.trim();
  if (caminho) {
    const semBarraFinal = caminho.replace(/\/+$/, "") || "/";
    const direto = TELA_DO_CAMINHO[semBarraFinal];
    if (direto) return direto;
    // Link com id no fim (`/tarefas/123`): vale a primeira parte do caminho.
    const raiz = `/${semBarraFinal.split("/")[1] ?? ""}`;
    const porRaiz = TELA_DO_CAMINHO[raiz];
    if (porRaiz) return porRaiz;
  }
  const tipo = notificacao.type?.trim().toLowerCase();
  if (tipo && TELA_DO_TIPO[tipo]) return TELA_DO_TIPO[tipo];
  return "notifications";
}

/** O aviso que vai para o sistema: título, corpo e o destino do clique. */
export type AvisoDaNotificacao = {
  titulo: string;
  corpo: string;
  destino: Destino;
};

/**
 * Notificação → aviso. Devolve `null` quando não há o que avisar (sem título),
 * para não mandar notificação vazia para o sistema.
 */
export function avisoDaNotificacao(notificacao: Notification): AvisoDaNotificacao | null {
  const titulo = notificacao.title?.trim();
  if (!titulo) return null;
  return {
    titulo,
    corpo: notificacao.body?.trim() ?? "",
    destino: destinoDaNotificacao(notificacao),
  };
}

/**
 * As notificações que merecem aviso nativo: as novas, que ainda não foram
 * avisadas nesta sessão.
 *
 * `jaAvisadas` é o conjunto de ids que o app já mostrou; a função não guarda
 * estado para poder ser testada e para o chamador decidir a hora de limpar.
 */
export function notificacoesParaAvisar(
  notificacoes: Notification[],
  jaAvisadas: ReadonlySet<string>,
): Notification[] {
  return notificacoes.filter((n) => n.isNew && !jaAvisadas.has(n.id) && Boolean(n.title?.trim()));
}
