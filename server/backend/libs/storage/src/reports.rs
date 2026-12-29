//! Relatórios sobre o Postgres: uma consulta por bloco, sem agregado em memória no
//! banco.
//!
//! Cada leitura é uma consulta só, sem N+1: as linhas vêm prontas e a conta é feita
//! no serviço, igual à do Nest. Os filtros de "vivo" (`deletedAt IS NULL`) e de
//! estado (`accountStatus = 'active'`) ficam no `WHERE`, não depois.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    ReportMessage, ReportRepository, ReportStoreError, ReportSurvey, ReportTask, ReportTransaction,
    ReportUser, TransactionType,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Todos os lançamentos, do mais recente para o mais antigo.
const LANCAMENTOS: &str = r#"SELECT "amount"::float8 AS amount, "type"::text AS transaction_type,
        "category" AS category, "date" AS date
    FROM "FinanceTransaction"
    ORDER BY "date" DESC"#;

/// As contas ativas.
const CONTAS: &str = r#"SELECT "id" AS id, "name" AS name, "initials" AS initials,
        "dept" AS dept, "roleName"::text AS role, "avatarGradient" AS avatar_gradient
    FROM "User"
    WHERE "accountStatus" = 'active'
    ORDER BY "id" ASC"#;

/// As tarefas vivas.
const TAREFAS: &str = r#"SELECT "assigneeId" AS assignee_id, "status"::text AS status,
        "dueDate" AS due_date, "completedAt" AS completed_at, "createdAt" AS created_at
    FROM "Task"
    WHERE "deletedAt" IS NULL"#;

/// As mensagens vivas.
const MENSAGENS: &str = r#"SELECT "senderId" AS sender_id, "createdAt" AS created_at
    FROM "Message"
    WHERE "deletedAt" IS NULL"#;

/// As tarefas criadas ou concluídas desde um instante, sem filtro de removida.
const TAREFAS_DA_SEMANA: &str = r#"SELECT "assigneeId" AS assignee_id, "status"::text AS status,
        "dueDate" AS due_date, "completedAt" AS completed_at, "createdAt" AS created_at
    FROM "Task"
    WHERE "createdAt" >= $1 OR "completedAt" >= $1"#;

/// As mensagens desde um instante, sem filtro de removida.
const MENSAGENS_DA_SEMANA: &str = r#"SELECT "senderId" AS sender_id, "createdAt" AS created_at
    FROM "Message"
    WHERE "createdAt" >= $1"#;

/// A última pesquisa de pulse.
const PESQUISA: &str = r#"SELECT "satisfaction" AS satisfaction, "responseCount" AS response_count,
        "totalExpected" AS total_expected, "week" AS week, "year" AS year
    FROM "PulseSurvey"
    ORDER BY "createdAt" DESC
    LIMIT 1"#;

/// Quantos feedbacks estão abertos ou em andamento.
const FEEDBACK_ABERTO: &str = r#"SELECT count(*) FROM "Feedback"
    WHERE "status" IN ('open', 'in_progress')"#;

/// Linha crua do lançamento.
#[derive(Debug, FromRow)]
struct TransactionRow {
    amount: f64,
    transaction_type: String,
    category: String,
    date: PrimitiveDateTime,
}

/// Linha crua da tarefa.
#[derive(Debug, FromRow)]
struct TaskRow {
    assignee_id: Option<String>,
    status: String,
    due_date: Option<PrimitiveDateTime>,
    completed_at: Option<PrimitiveDateTime>,
    created_at: PrimitiveDateTime,
}

/// Linha crua da mensagem.
#[derive(Debug, FromRow)]
struct MessageRow {
    sender_id: String,
    created_at: PrimitiveDateTime,
}

/// Linha crua da conta.
#[derive(Debug, FromRow)]
struct UserRow {
    id: String,
    name: String,
    initials: String,
    dept: String,
    role: String,
    avatar_gradient: String,
}

/// Linha crua da pesquisa.
#[derive(Debug, FromRow)]
struct SurveyRow {
    satisfaction: i32,
    response_count: i32,
    total_expected: i32,
    week: i32,
    year: i32,
}

/// Relatórios no Postgres.
#[derive(Clone)]
pub struct ReportStore {
    pool: PgPool,
}

impl ReportStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl ReportRepository for ReportStore {
    fn transactions(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportTransaction>, ReportStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<TransactionRow> = sqlx::query_as(LANCAMENTOS)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            linhas
                .into_iter()
                .map(|linha| {
                    let transaction_type = TransactionType::from_db(&linha.transaction_type)
                        .ok_or_else(|| {
                            ReportStoreError::Unavailable(format!(
                                "tipo desconhecido: {}",
                                linha.transaction_type
                            ))
                        })?;

                    Ok(ReportTransaction {
                        amount: linha.amount,
                        transaction_type,
                        category: linha.category,
                        date: linha.date.assume_utc(),
                    })
                })
                .collect()
        })
    }

    fn active_users(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportUser>, ReportStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<UserRow> = sqlx::query_as(CONTAS)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| ReportUser {
                    id: linha.id,
                    name: linha.name,
                    initials: linha.initials,
                    dept: linha.dept,
                    role: linha.role,
                    avatar_gradient: linha.avatar_gradient,
                })
                .collect())
        })
    }

    fn tasks(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportTask>, ReportStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<TaskRow> = sqlx::query_as(TAREFAS)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| ReportTask {
                    assignee_id: linha.assignee_id,
                    status: linha.status,
                    due_date: linha.due_date.map(PrimitiveDateTime::assume_utc),
                    completed_at: linha.completed_at.map(PrimitiveDateTime::assume_utc),
                    created_at: linha.created_at.assume_utc(),
                })
                .collect())
        })
    }

    fn messages(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportMessage>, ReportStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<MessageRow> = sqlx::query_as(MENSAGENS)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| ReportMessage {
                    sender_id: linha.sender_id,
                    created_at: linha.created_at.assume_utc(),
                })
                .collect())
        })
    }

    fn activity_tasks(
        &self,
        desde: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportTask>, ReportStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<TaskRow> = sqlx::query_as(TAREFAS_DA_SEMANA)
                .bind(desde)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| ReportTask {
                    assignee_id: linha.assignee_id,
                    status: linha.status,
                    due_date: linha.due_date.map(PrimitiveDateTime::assume_utc),
                    completed_at: linha.completed_at.map(PrimitiveDateTime::assume_utc),
                    created_at: linha.created_at.assume_utc(),
                })
                .collect())
        })
    }

    fn activity_messages(
        &self,
        desde: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<ReportMessage>, ReportStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<MessageRow> = sqlx::query_as(MENSAGENS_DA_SEMANA)
                .bind(desde)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| ReportMessage {
                    sender_id: linha.sender_id,
                    created_at: linha.created_at.assume_utc(),
                })
                .collect())
        })
    }

    fn latest_survey(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Option<ReportSurvey>, ReportStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linha: Option<SurveyRow> = sqlx::query_as(PESQUISA)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linha.map(|linha| ReportSurvey {
                satisfaction: linha.satisfaction,
                response_count: linha.response_count,
                total_expected: linha.total_expected,
                week: linha.week,
                year: linha.year,
            }))
        })
    }

    fn open_feedback(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<i64, ReportStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (total,): (i64,) = sqlx::query_as(FEEDBACK_ABERTO)
                .fetch_one(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(total)
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> ReportStoreError {
    ReportStoreError::Unavailable(error.to_string())
}
