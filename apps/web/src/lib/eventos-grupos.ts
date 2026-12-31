/**
 * De qual evento cada grupo de dados depende.
 *
 * Função pura de propósito: é a regra que decide o que a tela rebusca, e errar
 * aqui custa dado velho na tela ou requisição à toa. O mapa é o mesmo do ADR
 * 0016; a tabela de evento por recurso é do servidor.
 */
export type GrupoDeDados = "user" | "stats" | "notifications" | "team" | "tasks" | "activity";

const GRUPOS_DO_EVENTO: Record<string, GrupoDeDados[]> = {
  // Tarefa muda a lista, os contadores do topo e a atividade recente do painel.
  "tasks.changed": ["tasks", "stats", "activity"],
  // Notificação muda a central e o contador de não lidas.
  "notifications.changed": ["notifications", "stats"],
  // Mensagem aparece no contador de caixa; a lista em si é da tela de inbox.
  "messages.changed": ["stats"],
  "calendar.changed": ["stats"],
  "finance.changed": ["stats"],
  // Nome, avatar e cargo aparecem na equipe inteira.
  "user.changed": ["user", "team"],
};

/** Grupos afetados por um evento. Tipo desconhecido não invalida nada. */
export function gruposDoEvento(tipo: string): GrupoDeDados[] {
  return GRUPOS_DO_EVENTO[tipo] ?? [];
}
