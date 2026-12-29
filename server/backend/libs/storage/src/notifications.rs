//! Notificações sobre o Postgres: a lista do destinatário e a contagem de não lidas.
//!
//! Toda consulta carrega o `userId` do token no `WHERE`: não existe consulta de
//! notificação que não seja escopada ao destinatário.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{Notification, NotificationRepository, NotificationStoreError};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Quantas notificações a lista devolve: o mesmo `take: 50` do Nest.
const LIMITE: i64 = 50;

/// As últimas notificações de uma pessoa, da mais nova para a mais antiga.
const LISTA: &str = r#"SELECT "id" AS id, "userId" AS user_id, "title" AS title,
        "body" AS body, "type"::text AS kind, "isNew" AS is_new, "icon" AS icon,
        "iconBg" AS icon_bg, "iconColor" AS icon_color, "readAt" AS read_at,
        "link" AS link, "calendarEventId" AS calendar_event_id, "createdAt" AS created_at
    FROM "Notification"
    WHERE "userId" = $1
    ORDER BY "createdAt" DESC
    LIMIT $2"#;

/// Linha crua do aviso.
#[derive(Debug, FromRow)]
struct NotificationRow {
    id: String,
    user_id: String,
    title: String,
    body: String,
    kind: String,
    is_new: bool,
    icon: String,
    icon_bg: String,
    icon_color: String,
    read_at: Option<PrimitiveDateTime>,
    link: Option<String>,
    calendar_event_id: Option<String>,
    created_at: PrimitiveDateTime,
}

impl From<NotificationRow> for Notification {
    fn from(row: NotificationRow) -> Self {
        Self {
            id: row.id,
            user_id: row.user_id,
            title: row.title,
            body: row.body,
            kind: row.kind,
            is_new: row.is_new,
            icon: row.icon,
            icon_bg: row.icon_bg,
            icon_color: row.icon_color,
            read_at: row.read_at.map(PrimitiveDateTime::assume_utc),
            link: row.link,
            calendar_event_id: row.calendar_event_id,
            created_at: row.created_at.assume_utc(),
        }
    }
}

/// As notificações no Postgres.
#[derive(Debug, Clone)]
pub struct NotificationStore {
    pool: PgPool,
}

impl NotificationStore {
    /// O adaptador sobre um pool.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

/// Falha de banco virando falha do domínio.
fn unavailable(error: &sqlx::Error) -> NotificationStoreError {
    NotificationStoreError::Unavailable(error.to_string())
}

impl NotificationRepository for NotificationStore {
    fn list(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Notification>, NotificationStoreError>> + Send + '_>>
    {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<NotificationRow> = sqlx::query_as(LISTA)
                .bind(user_id)
                .bind(LIMITE)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(Notification::from).collect())
        })
    }

    fn unread_count(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i64, NotificationStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let (total,): (i64,) = sqlx::query_as(
                r#"SELECT count(*) FROM "Notification" WHERE "userId" = $1 AND "readAt" IS NULL"#,
            )
            .bind(user_id)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(total)
        })
    }

    fn mark_read(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, NotificationStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "Notification"
                SET "readAt" = $3, "isNew" = false
                WHERE "id" = $1 AND "userId" = $2"#,
            )
            .bind(id)
            .bind(user_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(resultado.rows_affected())
        })
    }

    fn mark_all_read(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, NotificationStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "Notification"
                SET "readAt" = $2, "isNew" = false
                WHERE "userId" = $1 AND "readAt" IS NULL"#,
            )
            .bind(user_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(resultado.rows_affected())
        })
    }
}
