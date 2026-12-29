//! Resposta das rotas de relatório, com a forma exata que a tela já lê.
//!
//! Nenhum agregado destes é guardado: todos nascem do cálculo do serviço, então o
//! formato mora aqui e o número vem de lá.

use serde::Serialize;

/// Os KPIs do topo da tela de relatórios.
#[derive(Debug, Clone, Serialize)]
pub struct KpisResponse {
    /// Receita do período.
    pub mrr: i64,
    /// Receita anualizada.
    pub arr: i64,
    /// Despesa.
    pub expenses: i64,
    /// Lucro.
    pub profit: i64,
    /// Margem, em pontos percentuais.
    #[serde(rename = "profitMargin")]
    pub profit_margin: i64,
    /// Contas ativas.
    #[serde(rename = "activeUsers")]
    pub active_users: i64,
    /// Tarefas concluídas.
    #[serde(rename = "tasksDone")]
    pub tasks_done: i64,
    /// Tarefas no total.
    #[serde(rename = "tasksTotal")]
    pub tasks_total: i64,
    /// Mensagens enviadas.
    #[serde(rename = "messagesSent")]
    pub messages_sent: i64,
    /// NPS da última pesquisa; `null` sem pesquisa.
    #[serde(rename = "npsScore")]
    pub nps_score: Option<i32>,
    /// Churn: `null`, porque o banco não tem a fonte.
    #[serde(rename = "churnRate")]
    pub churn_rate: Option<f64>,
    /// Feedbacks abertos ou em andamento.
    #[serde(rename = "openTickets")]
    pub open_tickets: i64,
    /// Uptime: `null`, porque o banco não tem a fonte.
    pub uptime: Option<f64>,
}

/// O resumo do período.
#[derive(Debug, Clone, Serialize)]
pub struct OverviewResponse {
    /// Os KPIs.
    pub kpis: KpisResponse,
    /// O período pedido.
    pub period: String,
}

/// Uma linha da tabela de desempenho.
#[derive(Debug, Clone, Serialize)]
pub struct TeamMemberResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Departamento.
    pub dept: String,
    /// Cargo, no nome do campo que o app lê.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Tarefas atribuídas.
    pub tasks: i64,
    /// Tarefas concluídas.
    #[serde(rename = "tasksDone")]
    pub tasks_done: i64,
    /// Tarefas abertas.
    #[serde(rename = "tasksOpen")]
    pub tasks_open: i64,
    /// Tarefas atrasadas.
    #[serde(rename = "tasksOverdue")]
    pub tasks_overdue: i64,
    /// A fatia concluída, em pontos percentuais; `null` sem tarefa.
    pub score: Option<i64>,
    /// Mensagens enviadas.
    pub messages: i64,
    /// Commits: `null`, porque o banco não tem a fonte.
    pub commits: Option<i64>,
}

/// Um mês da série financeira.
#[derive(Debug, Clone, Serialize)]
pub struct FinancialPointResponse {
    /// O mês, no rótulo pt-BR.
    pub month: String,
    /// Receita.
    pub revenue: i64,
    /// Despesa.
    pub expenses: i64,
    /// Lucro.
    pub profit: i64,
    /// Margem.
    pub margin: i64,
}

/// Uma fatia da despesa.
#[derive(Debug, Clone, Serialize)]
pub struct SliceResponse {
    /// Categoria.
    pub category: String,
    /// Valor.
    pub val: i64,
    /// Fatia, em pontos percentuais.
    pub pct: i64,
}

/// Um dia do gráfico de atividade.
#[derive(Debug, Clone, Serialize)]
pub struct ActivityDayResponse {
    /// O dia da semana, em pt-BR.
    pub day: String,
    /// Tarefas criadas.
    pub tasks: i64,
    /// Tarefas concluídas.
    pub completed: i64,
    /// Mensagens enviadas.
    pub messages: i64,
    /// Commits: `null`, porque o banco não tem a fonte.
    pub commits: Option<i64>,
}

/// O NPS da última pesquisa.
#[derive(Debug, Clone, Serialize)]
pub struct NpsResponse {
    /// A nota.
    pub score: Option<i32>,
    /// Quantos responderam.
    pub respondents: Option<i32>,
    /// Quantos eram esperados.
    pub expected: Option<i32>,
    /// Semana.
    pub week: Option<i32>,
    /// Ano.
    pub year: Option<i32>,
    /// A distribuição promotor/neutro/detrator: `null`, não é guardada.
    pub distribution: Option<serde_json::Value>,
}

/// O status de operação.
#[derive(Debug, Clone, Serialize)]
pub struct OperationsResponse {
    /// Uptime: `null`, sem fonte.
    pub uptime: Option<f64>,
    /// MTTR: `null`, sem fonte.
    pub mttr: Option<f64>,
    /// Incidentes no mês: `null`, sem fonte.
    #[serde(rename = "incidentsThisMonth")]
    pub incidents_this_month: Option<i64>,
    /// Frequência de deploy: `null`, sem fonte.
    #[serde(rename = "deployFrequency")]
    pub deploy_frequency: Option<f64>,
    /// Os sistemas: `null`, sem fonte.
    pub systems: Option<serde_json::Value>,
}

/// O relatório completo, numa resposta só.
#[derive(Debug, Clone, Serialize)]
pub struct FullReportResponse {
    /// O resumo.
    pub overview: OverviewResponse,
    /// A equipe.
    pub team: Vec<TeamMemberResponse>,
    /// A série financeira.
    pub financial: Vec<FinancialPointResponse>,
    /// A despesa por categoria.
    pub expenses: Vec<SliceResponse>,
    /// A atividade da semana.
    pub activity: Vec<ActivityDayResponse>,
    /// O NPS.
    pub nps: NpsResponse,
    /// O status de operação.
    pub operations: OperationsResponse,
}
