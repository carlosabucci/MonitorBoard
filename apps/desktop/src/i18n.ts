/**
 * i18n mínimo do app.
 *
 * Três idiomas, dicionário plano e uma função só. Nada de biblioteca: o app é
 * um painel de uma empresa, não um site com 40 locales, e uma dependência de
 * i18n custaria mais em bundle do que este arquivo custa em linhas.
 *
 * Regra do projeto: texto novo entra aqui, nunca solto no componente. Assim a
 * tela nova já nasce traduzível e as antigas migram aos poucos.
 */

export type Idioma = "pt" | "en" | "es";

export const IDIOMAS: { valor: Idioma; rotulo: string }[] = [
  { valor: "pt", rotulo: "Português" },
  { valor: "en", rotulo: "English" },
  { valor: "es", rotulo: "Español" },
];

const TEXTOS = {
  // Tarefas
  "tarefas.titulo": { pt: "Tarefas", en: "Tasks", es: "Tareas" },
  "tarefas.resumo": {
    pt: "{abertas} abertas · {atrasadas} atrasadas",
    en: "{abertas} open · {atrasadas} overdue",
    es: "{abertas} abiertas · {atrasadas} atrasadas",
  },
  "tarefas.nova": { pt: "Nova tarefa", en: "New task", es: "Nueva tarea" },
  "tarefas.acoes": { pt: "Ações das tarefas", en: "Task actions", es: "Acciones de tareas" },
  "tarefas.exportarCsv": { pt: "Exportar CSV", en: "Export CSV", es: "Exportar CSV" },
  "tarefas.arquivarConcluidas": {
    pt: "Arquivar concluídas",
    en: "Archive completed",
    es: "Archivar completadas",
  },
  "tarefas.buscar": { pt: "Buscar tarefa", en: "Search task", es: "Buscar tarea" },
  "tarefas.buscarPlaceholder": {
    pt: "Buscar por título ou responsável",
    en: "Search by title or assignee",
    es: "Buscar por título o responsable",
  },
  "tarefas.filtro.todas": { pt: "Todas", en: "All", es: "Todas" },
  "tarefas.filtro.todo": { pt: "A fazer", en: "To do", es: "Por hacer" },
  "tarefas.filtro.emAndamento": { pt: "Em andamento", en: "In progress", es: "En curso" },
  "tarefas.filtro.emAnalise": { pt: "Em análise", en: "In review", es: "En revisión" },
  "tarefas.filtro.concluidas": { pt: "Concluídas", en: "Completed", es: "Completadas" },
  "tarefas.coluna.tarefa": { pt: "Tarefa", en: "Task", es: "Tarea" },
  "tarefas.coluna.responsavel": { pt: "Responsável", en: "Assignee", es: "Responsable" },
  "tarefas.coluna.prazo": { pt: "Prazo", en: "Due", es: "Plazo" },
  "tarefas.coluna.prioridade": { pt: "Prioridade", en: "Priority", es: "Prioridad" },
  "tarefas.coluna.status": { pt: "Status", en: "Status", es: "Estado" },
  "tarefas.vazio": {
    pt: "Nenhuma tarefa neste filtro.",
    en: "No task in this filter.",
    es: "Ninguna tarea en este filtro.",
  },
  "tarefas.rodape": { pt: "{visiveis} de {total} tarefas", en: "{visiveis} of {total} tasks", es: "{visiveis} de {total} tareas" },
  "tarefas.selecionadas": {
    pt: "{n} selecionada(s)",
    en: "{n} selected",
    es: "{n} seleccionada(s)",
  },
  "prioridade.baixa": { pt: "Baixa", en: "Low", es: "Baja" },
  "prioridade.normal": { pt: "Normal", en: "Normal", es: "Normal" },
  "prioridade.alta": { pt: "Alta", en: "High", es: "Alta" },
  "prioridade.critica": { pt: "Crítica", en: "Urgent", es: "Crítica" },
  "status.todo": { pt: "A fazer", en: "To do", es: "Por hacer" },
  "status.emAndamento": { pt: "Em andamento", en: "In progress", es: "En curso" },
  "status.emAnalise": { pt: "Em análise", en: "In review", es: "En revisión" },
  "status.concluida": { pt: "Concluída", en: "Completed", es: "Completada" },
  // Projetos
  "projetos.titulo": { pt: "Projetos", en: "Projects", es: "Proyectos" },
  "projetos.resumo": { pt: "{ativos} ativos · {risco} em risco", en: "{ativos} active · {risco} at risk", es: "{ativos} activos · {risco} en riesgo" },
  "projetos.novo": { pt: "Novo projeto", en: "New project", es: "Nuevo proyecto" },
  "projetos.acoes": { pt: "Ações dos projetos", en: "Project actions", es: "Acciones de proyectos" },
  "projetos.exportarCsv": { pt: "Exportar CSV", en: "Export CSV", es: "Exportar CSV" },
  "projetos.arquivar": { pt: "Arquivar concluídos", en: "Archive completed", es: "Archivar completados" },
  "projetos.filtro.todos": { pt: "Todos", en: "All", es: "Todos" },
  "projetos.filtro.emDia": { pt: "Em dia", en: "On track", es: "Al día" },
  "projetos.filtro.emRisco": { pt: "Em risco", en: "At risk", es: "En riesgo" },
  "projetos.filtro.pausado": { pt: "Pausados", en: "Paused", es: "Pausados" },
  "projetos.filtro.concluido": { pt: "Concluídos", en: "Completed", es: "Completados" },
  "projetos.progresso": { pt: "{n}% concluído", en: "{n}% complete", es: "{n}% completado" },
  "projetos.prazo": { pt: "Entrega {data}", en: "Due {data}", es: "Entrega {data}" },
  "projetos.equipe": { pt: "{n} pessoas", en: "{n} people", es: "{n} personas" },
  "projetos.vazio": { pt: "Nenhum projeto neste filtro.", en: "No project in this filter.", es: "Ningún proyecto en este filtro." },
  "projetos.total": { pt: "{visiveis} de {total} projetos", en: "{visiveis} of {total} projects", es: "{visiveis} de {total} proyectos" },
  "statusProjeto.emDia": { pt: "Em dia", en: "On track", es: "Al día" },
  "statusProjeto.emRisco": { pt: "Em risco", en: "At risk", es: "En riesgo" },
  "statusProjeto.pausado": { pt: "Pausado", en: "Paused", es: "Pausado" },
  "statusProjeto.concluido": { pt: "Concluído", en: "Completed", es: "Completado" },
  // Relatórios
  "relatorios.titulo": { pt: "Relatórios", en: "Reports", es: "Informes" },
  "relatorios.resumo": { pt: "Últimos {periodo}", en: "Last {periodo}", es: "Últimos {periodo}" },
  "relatorios.exportarPdf": { pt: "Exportar PDF", en: "Export PDF", es: "Exportar PDF" },
  "relatorios.acoes": { pt: "Ações dos relatórios", en: "Report actions", es: "Acciones de informes" },
  "relatorios.exportarCsv": { pt: "Exportar CSV", en: "Export CSV", es: "Exportar CSV" },
  "relatorios.agendar": { pt: "Agendar envio por e-mail", en: "Schedule e-mail delivery", es: "Programar envío por correo" },
  "relatorios.periodo.7": { pt: "7 dias", en: "7 days", es: "7 días" },
  "relatorios.periodo.30": { pt: "30 dias", en: "30 days", es: "30 días" },
  "relatorios.periodo.90": { pt: "Trimestre", en: "Quarter", es: "Trimestre" },
  "relatorios.kpi.concluidas": { pt: "Tarefas concluídas", en: "Tasks completed", es: "Tareas completadas" },
  "relatorios.kpi.tempo": { pt: "Tempo médio de conclusão", en: "Average completion time", es: "Tiempo medio de cierre" },
  "relatorios.kpi.resposta": { pt: "Mensagens respondidas", en: "Messages answered", es: "Mensajes respondidos" },
  "relatorios.kpi.entregues": { pt: "Projetos entregues", en: "Projects delivered", es: "Proyectos entregados" },
  "relatorios.grafico.titulo": { pt: "Tarefas concluídas por semana", en: "Tasks completed per week", es: "Tareas completadas por semana" },
  "relatorios.grafico.nota": { pt: "oito semanas, contando a atual", en: "eight weeks, current included", es: "ocho semanas, incluida la actual" },
  "relatorios.pessoas.titulo": { pt: "Por pessoa", en: "By person", es: "Por persona" },
  "relatorios.pessoas.nota": { pt: "concluídas, abertas e atrasadas", en: "completed, open and overdue", es: "completadas, abiertas y atrasadas" },
  "relatorios.coluna.pessoa": { pt: "Pessoa", en: "Person", es: "Persona" },
  "relatorios.coluna.concluidas": { pt: "Concluídas", en: "Completed", es: "Completadas" },
  "relatorios.coluna.abertas": { pt: "Abertas", en: "Open", es: "Abiertas" },
  "relatorios.coluna.atrasadas": { pt: "Atrasadas", en: "Overdue", es: "Atrasadas" },
  "relatorios.semana": { pt: "Sem {n}", en: "Wk {n}", es: "Sem {n}" },
} as const;

export type ChaveTexto = keyof typeof TEXTOS;

const PADRAO: Idioma = "pt";

export function texto(chave: ChaveTexto, idioma: Idioma = PADRAO, variaveis?: Record<string, string | number>): string {
  const entrada = TEXTOS[chave];
  let saida: string = entrada[idioma] ?? entrada[PADRAO];
  if (variaveis) {
    for (const [nome, valor] of Object.entries(variaveis)) {
      // `split/join` em vez de `replaceAll`: o alvo do TS do app é anterior a ES2021.
      saida = saida.split(`{${nome}}`).join(String(valor));
    }
  }
  return saida;
}
