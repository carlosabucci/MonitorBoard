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

  // Financeiro
  "financeiro.titulo": { pt: "Financeiro", en: "Finance", es: "Finanzas" },
  "financeiro.resumo": {
    pt: "Margem de {margem}% · meta {meta}%",
    en: "{margem}% margin · {meta}% target",
    es: "Margen de {margem}% · meta {meta}%",
  },
  "financeiro.novoLancamento": { pt: "Novo lançamento", en: "New entry", es: "Nuevo movimiento" },
  "financeiro.acoes": { pt: "Ações do financeiro", en: "Finance actions", es: "Acciones de finanzas" },
  "financeiro.exportarCsv": { pt: "Exportar CSV", en: "Export CSV", es: "Exportar CSV" },
  "financeiro.exportarXlsx": { pt: "Exportar planilha", en: "Export spreadsheet", es: "Exportar hoja" },
  "financeiro.fecharMes": { pt: "Fechar o mês", en: "Close the month", es: "Cerrar el mes" },
  "financeiro.secao.visao": { pt: "Visão geral", en: "Overview", es: "Resumen" },
  "financeiro.secao.pessoas": { pt: "Pessoas", en: "People", es: "Personas" },
  "financeiro.secao.simulador": { pt: "Simulador", en: "Simulator", es: "Simulador" },
  "financeiro.secao.precos": { pt: "Margem e preço", en: "Margin and price", es: "Margen y precio" },
  "financeiro.kpi.receita": { pt: "Receita", en: "Revenue", es: "Ingresos" },
  "financeiro.kpi.despesa": { pt: "Despesa", en: "Expenses", es: "Gastos" },
  "financeiro.kpi.lucro": { pt: "Lucro", en: "Profit", es: "Beneficio" },
  "financeiro.kpi.margem": { pt: "Margem", en: "Margin", es: "Margen" },
  "financeiro.kpi.noMes": { pt: "no mês", en: "this month", es: "del mes" },
  "financeiro.kpi.receitaMenosDespesa": {
    pt: "receita menos despesa",
    en: "revenue minus expenses",
    es: "ingresos menos gastos",
  },
  "financeiro.kpi.meta": { pt: "meta {meta}%", en: "{meta}% target", es: "meta {meta}%" },
  "financeiro.grafico.titulo": { pt: "Receita e despesa por mês", en: "Revenue and expenses per month", es: "Ingresos y gastos por mes" },
  "financeiro.grafico.nota": { pt: "seis meses, contando o atual", en: "six months, current included", es: "seis meses, incluido el actual" },
  "financeiro.legenda.receita": { pt: "Receita", en: "Revenue", es: "Ingresos" },
  "financeiro.legenda.despesa": { pt: "Despesa", en: "Expenses", es: "Gastos" },
  "financeiro.categorias.titulo": { pt: "Despesa por categoria", en: "Expenses by category", es: "Gastos por categoría" },
  "financeiro.categorias.nota": { pt: "no mês", en: "this month", es: "del mes" },
  "financeiro.lancamentos.titulo": { pt: "Últimos lançamentos", en: "Latest entries", es: "Últimos movimientos" },
  "financeiro.lancamentos.nota": { pt: "oito mais recentes", en: "eight most recent", es: "ocho más recientes" },
  "financeiro.coluna.data": { pt: "Data", en: "Date", es: "Fecha" },
  "financeiro.coluna.descricao": { pt: "Descrição", en: "Description", es: "Descripción" },
  "financeiro.coluna.categoria": { pt: "Categoria", en: "Category", es: "Categoría" },
  "financeiro.coluna.valor": { pt: "Valor", en: "Amount", es: "Importe" },
  "financeiro.coluna.pessoa": { pt: "Pessoa", en: "Person", es: "Persona" },
  "financeiro.coluna.score": { pt: "Score", en: "Score", es: "Puntaje" },
  "financeiro.coluna.salario": { pt: "Salário", en: "Salary", es: "Salario" },
  "financeiro.coluna.mercado": { pt: "Mercado", en: "Market", es: "Mercado" },
  "financeiro.coluna.situacao": { pt: "Situação", en: "Position", es: "Situación" },
  "financeiro.situacao.abaixo": { pt: "Abaixo do mercado", en: "Below market", es: "Bajo mercado" },
  "financeiro.situacao.justo": { pt: "Na faixa", en: "In range", es: "En rango" },
  "financeiro.situacao.acima": { pt: "Acima do mercado", en: "Above market", es: "Sobre mercado" },
  "financeiro.pessoas.titulo": { pt: "Custo por pessoa", en: "Cost per person", es: "Costo por persona" },
  "financeiro.pessoas.nota": {
    pt: "score, salário e a faixa de mercado",
    en: "score, salary and market range",
    es: "puntaje, salario y rango de mercado",
  },
  "financeiro.simulador.titulo": { pt: "Simulador de custo", en: "Cost simulator", es: "Simulador de costo" },
  "financeiro.simulador.nota": { pt: "mude um número e veja o resultado", en: "change a number and see the result", es: "cambie un número y vea el resultado" },
  "financeiro.simulador.equipe": { pt: "Pessoas na equipe", en: "People on the team", es: "Personas en el equipo" },
  "financeiro.simulador.pessoas": { pt: "pessoas", en: "people", es: "personas" },
  "financeiro.simulador.salario": { pt: "Salário médio", en: "Average salary", es: "Salario medio" },
  "financeiro.simulador.fixos": { pt: "Custos fixos do mês", en: "Fixed costs of the month", es: "Costos fijos del mes" },
  "financeiro.simulador.fixosDica": {
    pt: "aluguel, ferramentas, contabilidade",
    en: "rent, tools, accounting",
    es: "alquiler, herramientas, contabilidad",
  },
  "financeiro.simulador.resultado": { pt: "Resultado", en: "Result", es: "Resultado" },
  "financeiro.simulador.resultadoNota": { pt: "com a receita do mês", en: "with this month's revenue", es: "con los ingresos del mes" },
  "financeiro.simulador.custoTime": { pt: "Custo do time", en: "Team cost", es: "Costo del equipo" },
  "financeiro.simulador.custoTotal": { pt: "Custo total", en: "Total cost", es: "Costo total" },
  "financeiro.simulador.resultadoMes": { pt: "Resultado do mês", en: "Result of the month", es: "Resultado del mes" },
  "financeiro.simulador.comReceita": {
    pt: "Receita considerada: {receita}",
    en: "Revenue used: {receita}",
    es: "Ingresos considerados: {receita}",
  },
  "financeiro.precos.titulo": { pt: "Custo e margem", en: "Cost and margin", es: "Costo y margen" },
  "financeiro.precos.nota": { pt: "o que a hora precisa custar", en: "what an hour has to cost", es: "lo que debe costar la hora" },
  "financeiro.precos.custoHora": { pt: "Custo por hora", en: "Cost per hour", es: "Costo por hora" },
  "financeiro.precos.porHora": { pt: "/h", en: "/h", es: "/h" },
  "financeiro.precos.horas": { pt: "Horas faturáveis no mês", en: "Billable hours per month", es: "Horas facturables al mes" },
  "financeiro.precos.porMes": { pt: "h/mês", en: "h/month", es: "h/mes" },
  "financeiro.precos.horasDica": {
    pt: "desconte reunião, proposta e retrabalho",
    en: "leave out meetings, proposals and rework",
    es: "descuente reuniones, propuestas y retrabajo",
  },
  "financeiro.precos.margem": { pt: "Margem alvo", en: "Target margin", es: "Margen objetivo" },
  "financeiro.precos.margemDica": { pt: "definida no plano da empresa", en: "set in the company plan", es: "definida en el plan" },
  "financeiro.precos.resultado": { pt: "Preço sugerido", en: "Suggested price", es: "Precio sugerido" },
  "financeiro.precos.resultadoNota": { pt: "com a margem alvo", en: "at the target margin", es: "con el margen objetivo" },
  "financeiro.precos.precoHora": { pt: "Por hora", en: "Per hour", es: "Por hora" },
  "financeiro.precos.precoDia": { pt: "Por dia (8 h)", en: "Per day (8 h)", es: "Por día (8 h)" },
  "financeiro.precos.receitaMes": { pt: "Receita no mês", en: "Revenue in the month", es: "Ingresos del mes" },
  "financeiro.precos.folga": { pt: "Sobra para o caixa", en: "Left for cash", es: "Queda para caja" },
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
