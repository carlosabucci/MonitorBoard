//! Leitura de tarefas sobre o Postgres, com o SQL explícito do adapter.
//!
//! O SQL é montado a partir de três pedaços fixos (recorte, filtro, ordem), sem
//! concatenação de valor: o único dado que vem do cliente é o id do usuário, e
//! ele entra como parâmetro. Por isso o texto vai em `AssertSqlSafe`: ele é
//! constante do código, e o que varia é só o número do parâmetro.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Task, TaskFilter, TaskPage, TaskPriority, TaskProject, TaskQuery, TaskRepository, TaskScope,
    TaskStats, TaskStatus, TaskStoreError, TaskUser,
};
use sqlx::{FromRow, PgPool};
use time::PrimitiveDateTime;

/// Colunas da listagem, com os nomes que o `FromRow` espera.
const SELECT_TASK: &str = r#"SELECT
        t."id"                AS id,
        t."title"             AS title,
        t."description"       AS description,
        t."tag"               AS tag,
        t."tagClass"          AS tag_class,
        t."status"::text      AS status,
        t."priority"::text    AS priority,
        t."dueDate"           AS due_date,
        t."completedAt"       AS completed_at,
        t."createdAt"         AS created_at,
        t."updatedAt"         AS updated_at,
        a."id"                AS assignee_id,
        a."name"              AS assignee_name,
        a."initials"          AS assignee_initials,
        a."avatarGradient"    AS assignee_gradient,
        c."id"                AS creator_id,
        c."name"              AS creator_name,
        c."initials"          AS creator_initials,
        p."id"                AS project_id,
        p."name"              AS project_name
    FROM "Task" t
    JOIN "User" c ON c."id" = t."creatorId"
    LEFT JOIN "User" a ON a."id" = t."assigneeId"
    LEFT JOIN "Project" p ON p."id" = t."projectId""#;

/// Ordem da listagem: a mesma do `TasksService`, que depende da ordem do enum.
const ORDER_TASKS: &str = r#" ORDER BY t."priority" DESC, t."dueDate" ASC, t."createdAt" DESC"#;

/// Recorte de quem vê tudo.
const SCOPE_ALL: &str = r#"t."deletedAt" IS NULL"#;

/// Recorte de quem vê o próprio: responsável ou criador, com o id em `$1`.
const SCOPE_MINE: &str = r#"t."deletedAt" IS NULL AND (t."assigneeId" = $1 OR t."creatorId" = $1)"#;

/// Linha crua da listagem.
#[derive(Debug, FromRow)]
struct TaskRow {
    id: String,
    title: String,
    description: Option<String>,
    tag: String,
    tag_class: String,
    status: String,
    priority: String,
    due_date: Option<PrimitiveDateTime>,
    completed_at: Option<PrimitiveDateTime>,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
    assignee_id: Option<String>,
    assignee_name: Option<String>,
    assignee_initials: Option<String>,
    assignee_gradient: Option<String>,
    creator_id: String,
    creator_name: String,
    creator_initials: String,
    project_id: Option<String>,
    project_name: Option<String>,
}

/// Números da tela de tarefas.
#[derive(Debug, FromRow)]
struct StatsRow {
    total: i64,
    pending: i64,
    done: i64,
    urgent: i64,
}

/// Repositório de tarefas sobre o pool do processo.
#[derive(Clone)]
pub struct TaskStore {
    pool: PgPool,
}

impl TaskStore {
    /// Monta o repositório com o pool já aberto.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

/// Predicado do recorte, sem o `WHERE`.
const fn scope_sql(scope: &TaskScope) -> &'static str {
    match scope {
        TaskScope::All => SCOPE_ALL,
        TaskScope::Mine(_) => SCOPE_MINE,
    }
}

/// Predicado do filtro de status, quando há um.
const fn filter_sql(filter: TaskFilter) -> &'static str {
    match filter {
        TaskFilter::All => "",
        TaskFilter::Pending => r#" AND t."status" IN ('todo', 'in_progress', 'review')"#,
        TaskFilter::Done => r#" AND t."status" = 'done'"#,
    }
}

impl TaskRepository for TaskStore {
    fn list(
        &self,
        query: TaskQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TaskPage, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            let scope = scope_sql(&query.scope);
            let filter = filter_sql(query.filter);
            let first = if matches!(query.scope, TaskScope::All) {
                1
            } else {
                2
            };

            let listing = format!(
                "{SELECT_TASK} WHERE {scope}{filter}{ORDER_TASKS} LIMIT ${first} OFFSET ${}",
                first + 1
            );
            let counting =
                format!(r#"SELECT count(*) AS total FROM "Task" t WHERE {scope}{filter}"#);

            let mut rows = sqlx::query_as::<_, TaskRow>(sqlx::AssertSqlSafe(listing));
            let mut counted = sqlx::query_as::<_, (i64,)>(sqlx::AssertSqlSafe(counting));
            if let TaskScope::Mine(id) = &query.scope {
                rows = rows.bind(id);
                counted = counted.bind(id);
            }

            let rows = rows
                .bind(query.limit)
                .bind(query.offset)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;
            let (total,) = counted
                .fetch_one(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            let tasks = rows
                .into_iter()
                .map(TaskRow::into_task)
                .collect::<Result<Vec<_>, _>>()?;

            Ok(TaskPage { tasks, total })
        })
    }

    fn stats(
        &self,
        scope: TaskScope,
    ) -> Pin<Box<dyn Future<Output = Result<TaskStats, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            let sql = format!(
                r#"SELECT
                        count(*) AS total,
                        count(*) FILTER (WHERE t."status" IN ('todo', 'in_progress', 'review')) AS pending,
                        count(*) FILTER (WHERE t."status" = 'done') AS done,
                        count(*) FILTER (WHERE t."priority" = 'urgent' AND t."status" <> 'done') AS urgent
                    FROM "Task" t
                    WHERE {}"#,
                scope_sql(&scope)
            );

            let mut query = sqlx::query_as::<_, StatsRow>(sqlx::AssertSqlSafe(sql));
            if let TaskScope::Mine(id) = &scope {
                query = query.bind(id);
            }

            let row = query
                .fetch_one(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(TaskStats {
                total: row.total,
                pending: row.pending,
                done: row.done,
                urgent: row.urgent,
            })
        })
    }
}

/// Erro de banco vira erro de porta, sem vazar o SQL para a resposta.
fn unavailable(error: &sqlx::Error) -> TaskStoreError {
    TaskStoreError::Unavailable(error.to_string())
}

impl TaskRow {
    /// Converte a linha no tipo do domínio, recusando valor que o domínio não conhece.
    fn into_task(self) -> Result<Task, TaskStoreError> {
        let status = TaskStatus::from_db(&self.status).ok_or_else(|| TaskStoreError::Corrupt {
            column: "Task.status",
            value: self.status.clone(),
        })?;
        let priority =
            TaskPriority::from_db(&self.priority).ok_or_else(|| TaskStoreError::Corrupt {
                column: "Task.priority",
                value: self.priority.clone(),
            })?;

        let assignee = match (self.assignee_id, self.assignee_name, self.assignee_initials) {
            (Some(id), Some(name), Some(initials)) => Some(TaskUser {
                id,
                name,
                initials,
                avatar_gradient: self.assignee_gradient,
            }),
            _ => None,
        };

        let project = match (self.project_id, self.project_name) {
            (Some(id), Some(name)) => Some(TaskProject { id, name }),
            _ => None,
        };

        Ok(Task {
            id: self.id,
            title: self.title,
            description: self.description,
            tag: self.tag,
            tag_class: self.tag_class,
            status,
            priority,
            due_date: self.due_date.map(PrimitiveDateTime::assume_utc),
            completed_at: self.completed_at.map(PrimitiveDateTime::assume_utc),
            created_at: self.created_at.assume_utc(),
            updated_at: self.updated_at.assume_utc(),
            assignee,
            creator: TaskUser {
                id: self.creator_id,
                name: self.creator_name,
                initials: self.creator_initials,
                avatar_gradient: None,
            },
            project,
        })
    }
}
