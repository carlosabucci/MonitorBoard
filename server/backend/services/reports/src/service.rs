//! Relatórios: os oito agregados da tela, montados a partir das linhas do banco.
//!
//! A conta é a do Nest, inclusive onde ele devolve `null` em vez de número: churn,
//! uptime, MTTR, incidente, frequência de deploy, commit e a distribuição do NPS não
//! têm fonte no banco, e zero seria informação falsa. O `null` é contrato.

use std::collections::HashMap;
use std::sync::Arc;

use monitorboard_domain::{
    ReportMessage, ReportRepository, ReportStoreError, ReportSurvey, ReportTask, ReportTransaction,
    ReportUser, TransactionType,
};
use time::{Date, Duration, OffsetDateTime, Weekday};

use crate::dto::{
    ActivityDayResponse, FinancialPointResponse, FullReportResponse, KpisResponse, NpsResponse,
    OperationsResponse, OverviewResponse, SliceResponse, TeamMemberResponse,
};

/// Quantos meses a série financeira mostra por padrão.
pub const TREND_MONTHS: i64 = 6;

/// Quantos dias o gráfico de atividade cobre.
pub const ACTIVITY_DAYS: i64 = 7;

/// Falha no módulo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ReportError {
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<ReportStoreError> for ReportError {
    fn from(error: ReportStoreError) -> Self {
        match error {
            ReportStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct ReportService {
    reports: Arc<dyn ReportRepository>,
}

impl ReportService {
    /// Junta o repositório de relatórios.
    #[must_use]
    pub fn new(reports: Arc<dyn ReportRepository>) -> Self {
        Self { reports }
    }

    /// Os KPIs do período.
    ///
    /// # Errors
    ///
    /// Returns [`ReportError::Store`] when the database does not answer.
    pub async fn overview(&self, period: Option<&str>) -> Result<OverviewResponse, ReportError> {
        let txs = self.reports.transactions().await?;
        let users = self.reports.active_users().await?;
        let tasks = self.reports.tasks().await?;
        let messages = self.reports.messages().await?;
        let survey = self.reports.latest_survey().await?;
        let open_feedback = self.reports.open_feedback().await?;

        let (revenue, expenses) = totais(&txs);
        let profit = revenue - expenses;
        let tasks_done =
            i64::try_from(tasks.iter().filter(|tarefa| tarefa.is_done()).count()).unwrap_or(0);

        Ok(OverviewResponse {
            kpis: KpisResponse {
                mrr: js_round(revenue),
                arr: js_round(revenue * 12.0),
                expenses: js_round(expenses),
                profit: js_round(profit),
                profit_margin: margem(profit, revenue),
                active_users: i64::try_from(users.len()).unwrap_or(0),
                tasks_done,
                tasks_total: i64::try_from(tasks.len()).unwrap_or(0),
                messages_sent: i64::try_from(messages.len()).unwrap_or(0),
                nps_score: survey.map(|pesquisa| pesquisa.satisfaction),
                churn_rate: None,
                open_tickets: open_feedback,
                uptime: None,
            },
            period: period.unwrap_or("current").to_owned(),
        })
    }

    /// O desempenho por pessoa.
    ///
    /// # Errors
    ///
    /// Returns [`ReportError::Store`] when the database does not answer.
    pub async fn team(&self) -> Result<Vec<TeamMemberResponse>, ReportError> {
        let users = self.reports.active_users().await?;
        let tasks = self.reports.tasks().await?;
        let messages = self.reports.messages().await?;
        let agora = OffsetDateTime::now_utc();

        Ok(users
            .iter()
            .map(|conta| desempenho(conta, &tasks, &messages, agora))
            .collect())
    }

    /// A série financeira mensal.
    ///
    /// # Errors
    ///
    /// Returns [`ReportError::Store`] when the database does not answer.
    pub async fn financial(&self, meses: i64) -> Result<Vec<FinancialPointResponse>, ReportError> {
        let txs = self.reports.transactions().await?;

        Ok(serie(&txs, meses))
    }

    /// A despesa por categoria.
    ///
    /// # Errors
    ///
    /// Returns [`ReportError::Store`] when the database does not answer.
    pub async fn expenses(&self) -> Result<Vec<SliceResponse>, ReportError> {
        let txs = self.reports.transactions().await?;
        let (_, total) = totais(&txs);

        Ok(por_categoria(&txs, total))
    }

    /// A atividade dos últimos sete dias.
    ///
    /// # Errors
    ///
    /// Returns [`ReportError::Store`] when the database does not answer.
    pub async fn activity(&self) -> Result<Vec<ActivityDayResponse>, ReportError> {
        let agora = OffsetDateTime::now_utc();
        let inicio = agora.date() - Duration::days(ACTIVITY_DAYS - 1);

        // O Nest não filtra removida aqui: o gráfico conta o que aconteceu no dia.
        let tasks = self
            .reports
            .activity_tasks(inicio.midnight().assume_utc())
            .await?;
        let messages = self
            .reports
            .activity_messages(inicio.midnight().assume_utc())
            .await?;

        Ok(semana(&tasks, &messages, agora))
    }

    /// O NPS da última pesquisa.
    ///
    /// # Errors
    ///
    /// Returns [`ReportError::Store`] when the database does not answer.
    pub async fn nps(&self) -> Result<NpsResponse, ReportError> {
        let survey = self.reports.latest_survey().await?;

        Ok(nps(survey.as_ref()))
    }

    /// O status de operação, que hoje não tem fonte no banco.
    #[must_use]
    pub fn operations(&self) -> OperationsResponse {
        OperationsResponse {
            uptime: None,
            mttr: None,
            incidents_this_month: None,
            deploy_frequency: None,
            systems: None,
        }
    }

    /// O relatório completo, com os sete blocos numa resposta.
    ///
    /// # Errors
    ///
    /// Returns [`ReportError::Store`] when the database does not answer.
    pub async fn full(&self, period: Option<&str>) -> Result<FullReportResponse, ReportError> {
        let (overview, team, financial, expenses, activity, nps) = tokio::join!(
            self.overview(period),
            self.team(),
            self.financial(TREND_MONTHS),
            self.expenses(),
            self.activity(),
            self.nps(),
        );

        Ok(FullReportResponse {
            overview: overview?,
            team: team?,
            financial: financial?,
            expenses: expenses?,
            activity: activity?,
            nps: nps?,
            operations: self.operations(),
        })
    }
}

/// O `months` da query, com o `+months` do Nest: texto inválido vira "todos os meses".
#[must_use]
pub fn meses_da_query(valor: Option<&str>) -> i64 {
    match valor.filter(|texto| !texto.is_empty()) {
        Some(texto) => texto.parse::<i64>().unwrap_or(0),
        None => TREND_MONTHS,
    }
}

/// A linha de desempenho de uma pessoa.
fn desempenho(
    conta: &ReportUser,
    tasks: &[ReportTask],
    messages: &[ReportMessage],
    agora: OffsetDateTime,
) -> TeamMemberResponse {
    let minhas: Vec<&ReportTask> = tasks
        .iter()
        .filter(|tarefa| tarefa.assignee_id.as_deref() == Some(conta.id.as_str()))
        .collect();

    let concluidas = minhas.iter().filter(|tarefa| tarefa.is_done()).count();
    let abertas: Vec<&&ReportTask> = minhas.iter().filter(|tarefa| !tarefa.is_done()).collect();
    let atrasadas = abertas
        .iter()
        .filter(|tarefa| tarefa.due_date.is_some_and(|prazo| prazo < agora))
        .count();

    let total = i64::try_from(minhas.len()).unwrap_or(0);
    let feitas = i64::try_from(concluidas).unwrap_or(0);

    TeamMemberResponse {
        id: conta.id.clone(),
        name: conta.name.clone(),
        initials: conta.initials.clone(),
        dept: conta.dept.clone(),
        role_name: conta.role.clone(),
        avatar_gradient: conta.avatar_gradient.clone(),
        tasks: total,
        tasks_done: feitas,
        tasks_open: i64::try_from(abertas.len()).unwrap_or(0),
        tasks_overdue: i64::try_from(atrasadas).unwrap_or(0),
        score: if total > 0 {
            Some(js_round(como_f64(feitas) / como_f64(total) * 100.0))
        } else {
            None
        },
        messages: i64::try_from(
            messages
                .iter()
                .filter(|mensagem| mensagem.sender_id == conta.id)
                .count(),
        )
        .unwrap_or(0),
        commits: None,
    }
}

/// A série mensal, agrupada pelo rótulo pt-BR do mês.
fn serie(txs: &[ReportTransaction], meses: i64) -> Vec<FinancialPointResponse> {
    let mut ordem: Vec<String> = Vec::new();
    let mut somas: HashMap<String, (f64, f64)> = HashMap::new();

    for tx in txs.iter().rev() {
        let rotulo = mes_ptbr(tx.date.year(), u8::from(tx.date.month()));

        if !somas.contains_key(&rotulo) {
            ordem.push(rotulo.clone());
        }

        let soma = somas.entry(rotulo).or_insert((0.0, 0.0));

        match tx.transaction_type {
            TransactionType::Revenue => soma.0 += tx.amount,
            TransactionType::Expense => soma.1 += tx.amount,
            TransactionType::Transfer => {}
        }
    }

    let inicio = if meses > 0 {
        ordem
            .len()
            .saturating_sub(usize::try_from(meses).unwrap_or(0))
    } else {
        0
    };

    ordem
        .into_iter()
        .skip(inicio)
        .map(|rotulo| {
            let (revenue, expenses) = somas.get(&rotulo).copied().unwrap_or((0.0, 0.0));

            FinancialPointResponse {
                month: rotulo,
                revenue: js_round(revenue),
                expenses: js_round(expenses),
                profit: js_round(revenue - expenses),
                margin: margem(revenue - expenses, revenue),
            }
        })
        .collect()
}

/// A despesa por categoria, da maior para a menor.
fn por_categoria(txs: &[ReportTransaction], total: f64) -> Vec<SliceResponse> {
    let mut ordem: Vec<String> = Vec::new();
    let mut somas: HashMap<String, f64> = HashMap::new();

    for tx in txs
        .iter()
        .filter(|tx| tx.transaction_type == TransactionType::Expense)
    {
        if !somas.contains_key(&tx.category) {
            ordem.push(tx.category.clone());
        }

        *somas.entry(tx.category.clone()).or_insert(0.0) += tx.amount;
    }

    let mut fatias: Vec<SliceResponse> = ordem
        .into_iter()
        .map(|categoria| {
            let soma = somas.get(&categoria).copied().unwrap_or(0.0);

            SliceResponse {
                val: js_round(soma),
                pct: if total > 0.0 {
                    js_round(soma / total * 100.0)
                } else {
                    0
                },
                category: categoria,
            }
        })
        .collect();

    fatias.sort_by_key(|fatia| std::cmp::Reverse(fatia.val));

    fatias
}

/// Os sete dias do gráfico, contados da meia-noite de hoje.
fn semana(
    tasks: &[ReportTask],
    messages: &[ReportMessage],
    agora: OffsetDateTime,
) -> Vec<ActivityDayResponse> {
    let inicio = agora.date() - Duration::days(ACTIVITY_DAYS - 1);

    (0..ACTIVITY_DAYS)
        .map(|indice| {
            let dia = inicio + Duration::days(indice);

            ActivityDayResponse {
                day: rotulo_do_dia(dia.weekday()).to_owned(),
                tasks: contar(tasks.iter().map(|tarefa| tarefa.created_at), dia),
                completed: contar(tasks.iter().filter_map(|tarefa| tarefa.completed_at), dia),
                messages: contar(messages.iter().map(|mensagem| mensagem.created_at), dia),
                commits: None,
            }
        })
        .collect()
}

/// Quantos instantes caem no dia.
fn contar(instantes: impl Iterator<Item = OffsetDateTime>, dia: Date) -> i64 {
    i64::try_from(instantes.filter(|instante| instante.date() == dia).count()).unwrap_or(0)
}

/// O NPS a partir da última pesquisa.
fn nps(survey: Option<&ReportSurvey>) -> NpsResponse {
    match survey {
        Some(pesquisa) => NpsResponse {
            score: Some(pesquisa.satisfaction),
            respondents: Some(pesquisa.response_count),
            expected: Some(pesquisa.total_expected),
            week: Some(pesquisa.week),
            year: Some(pesquisa.year),
            distribution: None,
        },
        None => NpsResponse {
            score: None,
            respondents: None,
            expected: None,
            week: None,
            year: None,
            distribution: None,
        },
    }
}

/// A soma de receita e despesa.
fn totais(txs: &[ReportTransaction]) -> (f64, f64) {
    let revenue: f64 = txs
        .iter()
        .filter(|tx| tx.transaction_type == TransactionType::Revenue)
        .map(|tx| tx.amount)
        .sum();

    let expenses: f64 = txs
        .iter()
        .filter(|tx| tx.transaction_type == TransactionType::Expense)
        .map(|tx| tx.amount)
        .sum();

    (revenue, expenses)
}

/// A margem, em pontos percentuais, sem dividir por zero.
fn margem(profit: f64, revenue: f64) -> i64 {
    if revenue > 0.0 {
        js_round(profit / revenue * 100.0)
    } else {
        0
    }
}

/// O nome curto do dia da semana, como o `['Dom','Seg',…]` do Nest.
fn rotulo_do_dia(dia: Weekday) -> &'static str {
    match dia {
        Weekday::Sunday => "Dom",
        Weekday::Monday => "Seg",
        Weekday::Tuesday => "Ter",
        Weekday::Wednesday => "Qua",
        Weekday::Thursday => "Qui",
        Weekday::Friday => "Sex",
        Weekday::Saturday => "Sáb",
    }
}

/// `dez. de 26`, o rótulo do mês.
#[must_use]
pub fn mes_ptbr(ano: i32, mes: u8) -> String {
    let mes = time::Month::try_from(mes).unwrap_or(time::Month::January);

    format!("{} de {:02}", mes_curto(mes), ano.rem_euclid(100))
}

/// O nome curto do mês, como o `pt-BR` do Node.
fn mes_curto(mes: time::Month) -> &'static str {
    match mes {
        time::Month::January => "jan.",
        time::Month::February => "fev.",
        time::Month::March => "mar.",
        time::Month::April => "abr.",
        time::Month::May => "mai.",
        time::Month::June => "jun.",
        time::Month::July => "jul.",
        time::Month::August => "ago.",
        time::Month::September => "set.",
        time::Month::October => "out.",
        time::Month::November => "nov.",
        time::Month::December => "dez.",
    }
}

/// `Math.round`: metade para cima.
#[must_use]
#[allow(clippy::cast_possible_truncation)]
pub fn js_round(valor: f64) -> i64 {
    (valor + 0.5).floor() as i64
}

/// Um inteiro como número, para a conta ser a mesma do JavaScript.
#[allow(clippy::cast_precision_loss)]
fn como_f64(valor: i64) -> f64 {
    valor as f64
}
