//! Leitura de tarefas sobre o Postgres, com o SQL explícito do adapter.
//!
//! O SQL é montado a partir de três pedaços fixos (recorte, filtro, ordem), sem
//! concatenação de valor: o único dado que vem do cliente é o id do usuário, e
//! ele entra como parâmetro. Por isso o texto vai em `AssertSqlSafe`: ele é
//! constante do código, e o que varia é só o número do parâmetro.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    CompletedAtChange, Task, TaskActivity, TaskChartDay, TaskDraft, TaskFilter, TaskPage,
    TaskPriority, TaskProject, TaskQuery, TaskRepository, TaskScope, TaskStats, TaskStatus,
    TaskStoreError, TaskUpdate, TaskUser,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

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

/// Uma tarefa pelo id, sem filtrar removida: o Nest também acha a removida no `findUnique`.
const SELECT_ONE: &str = r#" WHERE t."id" = $1"#;

/// Ordem da listagem: a mesma do `TasksService`, que depende da ordem do enum.
const ORDER_TASKS: &str = r#" ORDER BY t."priority" DESC, t."dueDate" ASC, t."createdAt" DESC"#;

/// Recorte de quem vê tudo.
const SCOPE_ALL: &str = r#"t."deletedAt" IS NULL"#;

/// Recorte do gráfico de quem vê tudo: o `$1` do gráfico já é a janela em dias.
const CHART_SCOPE_ALL: &str = r#"t."deletedAt" IS NULL"#;

/// Recorte do gráfico de quem vê o próprio: responsável ou criador, com o id em `$2`.
const CHART_SCOPE_MINE: &str =
    r#"t."deletedAt" IS NULL AND (t."assigneeId" = $2 OR t."creatorId" = $2)"#;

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

/// Linha crua de um dia do gráfico.
#[derive(Debug, FromRow)]
struct ChartRow {
    date: String,
    created: i64,
    completed: i64,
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

            // As duas consultas não dependem uma da outra: vão juntas, como o
            // `Promise.all` do Nest. `count(*) OVER()` numa consulta só foi medido pior
            // (14,8 ms contra 9,8 + 3,1 em paralelo), então a contagem continua a dela.
            let (rows, (total,)) = tokio::try_join!(
                rows.bind(query.limit)
                    .bind(query.offset)
                    .fetch_all(&self.pool),
                counted.fetch_one(&self.pool),
            )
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

    fn chart(
        &self,
        scope: TaskScope,
        days: i32,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<TaskChartDay>, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            let escopo = match &scope {
                TaskScope::All => CHART_SCOPE_ALL,
                TaskScope::Mine(_) => CHART_SCOPE_MINE,
            };

            // A janela é a mesma do Nest: `CURRENT_DATE` do banco, e não o relógio do
            // processo, para as duas APIs contarem o mesmo dia.
            let sql = format!(
                r#"WITH dias AS (
                        SELECT generate_series(
                            CURRENT_DATE - $1::int,
                            CURRENT_DATE,
                            '1 day'::interval
                        )::date AS dia
                    ),
                    criadas AS (
                        SELECT t."createdAt"::date AS dia, count(*)::bigint AS total
                        FROM "Task" t
                        WHERE {escopo} AND t."createdAt" >= CURRENT_DATE - $1::int
                        GROUP BY 1
                    ),
                    concluidas AS (
                        SELECT t."completedAt"::date AS dia, count(*)::bigint AS total
                        FROM "Task" t
                        WHERE {escopo}
                          AND t."completedAt" IS NOT NULL
                          AND t."completedAt" >= CURRENT_DATE - $1::int
                        GROUP BY 1
                    )
                    SELECT to_char(d.dia, 'YYYY-MM-DD') AS date,
                           COALESCE(c.total, 0) AS created,
                           COALESCE(k.total, 0) AS completed
                    FROM dias d
                    LEFT JOIN criadas   c ON c.dia = d.dia
                    LEFT JOIN concluidas k ON k.dia = d.dia
                    ORDER BY d.dia ASC"#
            );

            let mut query = sqlx::query_as::<_, ChartRow>(sqlx::AssertSqlSafe(sql))
                .bind(days.saturating_sub(1));
            if let TaskScope::Mine(id) = &scope {
                query = query.bind(id);
            }

            let linhas = query
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| TaskChartDay {
                    date: linha.date,
                    created: linha.created,
                    completed: linha.completed,
                })
                .collect())
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>> {
        let id = id.to_owned();
        Box::pin(async move { fetch(&self.pool, &id).await })
    }

    fn create(
        &self,
        id: String,
        draft: TaskDraft,
        creator_id: String,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Task, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            let instant = naive(now);

            sqlx::query(
                r#"INSERT INTO "Task"
                    ("id", "title", "description", "tag", "tagClass", "priority", "dueDate",
                     "assigneeId", "creatorId", "projectId", "createdAt", "updatedAt")
                   VALUES ($1, $2, $3, $4, $5, $6::text::"TaskPriority", $7, $8, $9, $10, $11, $11)"#,
            )
            .bind(&id)
            .bind(&draft.title)
            .bind(&draft.description)
            .bind(&draft.tag)
            .bind(&draft.tag_class)
            .bind(draft.priority.as_str())
            .bind(draft.due_date.map(naive))
            .bind(&draft.assignee_id)
            .bind(&creator_id)
            .bind(&draft.project_id)
            .bind(instant)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            fetch(&self.pool, &id).await?.ok_or_else(|| {
                TaskStoreError::Unavailable("a tarefa criada nao foi encontrada".to_owned())
            })
        })
    }

    fn update(
        &self,
        id: String,
        update: TaskUpdate,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            let instant = naive(now);
            let changes = update.changes;
            // O carimbo é o instante da chamada: o fluxo resolve `Stamp(now)` com o mesmo `now`.
            let mode = match update.completed_at {
                CompletedAtChange::Keep => "keep",
                CompletedAtChange::Stamp(_) => "stamp",
                CompletedAtChange::Clear => "clear",
            };

            // Campo ausente vai como nulo e o `COALESCE` mantém a coluna: só o que veio muda.
            let affected = sqlx::query(
                r#"UPDATE "Task" SET
                    "title"       = COALESCE($2, "title"),
                    "description" = COALESCE($3, "description"),
                    "tag"         = COALESCE($4, "tag"),
                    "tagClass"    = COALESCE($5, "tagClass"),
                    "priority"    = COALESCE($6::text::"TaskPriority", "priority"),
                    "dueDate"     = COALESCE($7, "dueDate"),
                    "assigneeId"  = COALESCE($8, "assigneeId"),
                    "projectId"   = COALESCE($9, "projectId"),
                    "status"      = COALESCE($10::text::"TaskStatus", "status"),
                    "completedAt" = CASE $11::text
                        WHEN 'stamp' THEN $1::timestamp
                        WHEN 'clear' THEN NULL
                        ELSE "completedAt"
                    END,
                    "updatedAt"   = $1
                   WHERE "id" = $12"#,
            )
            .bind(instant)
            .bind(&changes.title)
            .bind(&changes.description)
            .bind(&changes.tag)
            .bind(&changes.tag_class)
            .bind(changes.priority.map(TaskPriority::as_str))
            .bind(changes.due_date.map(naive))
            .bind(&changes.assignee_id)
            .bind(&changes.project_id)
            .bind(update.status.map(TaskStatus::as_str))
            .bind(mode)
            .bind(&id)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?
            .rows_affected();

            if affected == 0 {
                return Ok(None);
            }

            fetch(&self.pool, &id).await
        })
    }

    fn soft_delete(
        &self,
        id: String,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            let instant = naive(now);

            let affected = sqlx::query(
                r#"UPDATE "Task" SET "deletedAt" = $2, "updatedAt" = $2 WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(instant)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?
            .rows_affected();

            Ok(affected > 0)
        })
    }

    fn log_activity(
        &self,
        activity: TaskActivity,
    ) -> Pin<Box<dyn Future<Output = Result<(), TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "Activity" ("id", "userId", "text", "boldParts", "dotColor")
                   VALUES ($1, $2, $3, $4, $5)"#,
            )
            .bind(&activity.id)
            .bind(&activity.user_id)
            .bind(&activity.text)
            .bind(&activity.bold_parts)
            .bind(&activity.dot_color)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}

/// Uma tarefa pelo id, com os joins da listagem.
async fn fetch(pool: &PgPool, id: &str) -> Result<Option<Task>, TaskStoreError> {
    let sql = format!("{SELECT_TASK}{SELECT_ONE}");

    let row = sqlx::query_as::<_, TaskRow>(sqlx::AssertSqlSafe(sql))
        .bind(id)
        .fetch_optional(pool)
        .await
        .map_err(|error| unavailable(&error))?;

    row.map(TaskRow::into_task).transpose()
}

/// Instante do domínio no tipo que a coluna `TIMESTAMP(3)` guarda.
fn naive(instant: OffsetDateTime) -> PrimitiveDateTime {
    let utc = instant.to_offset(time::UtcOffset::UTC);
    utc.date().with_time(utc.time())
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
