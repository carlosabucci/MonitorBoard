//! Estatísticas no Postgres: os sete contadores do painel, num SELECT só.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{Dashboard, StatsRepository, StatsStoreError};
use sqlx::Row;
use sqlx::postgres::PgPool;

/// Os sete contadores.
///
/// Um SELECT só, e não sete em paralelo como no Nest: os números saem do mesmo
/// instante, e não de sete fotografias que podem discordar entre si.
const PAINEL: &str = r#"SELECT
        (SELECT count(*) FROM "Message" m
          WHERE m."deletedAt" IS NULL
            AND (m."recipientId" = $1
                 OR (m."isBroadcast" = true AND m."senderId" <> $1))) AS inbox,
        (SELECT count(*) FROM "Message" m
          WHERE m."deletedAt" IS NULL AND m."readAt" IS NULL
            AND (m."recipientId" = $1
                 OR (m."isBroadcast" = true AND m."senderId" <> $1))) AS inbox_unread,
        (SELECT count(*) FROM "Task" t
          WHERE t."deletedAt" IS NULL
            AND (t."assigneeId" = $1 OR t."creatorId" = $1)) AS todo,
        (SELECT count(*) FROM "Task" t
          WHERE t."deletedAt" IS NULL
            AND (t."assigneeId" = $1 OR t."creatorId" = $1)
            AND t."status" IN ('todo'::"TaskStatus", 'in_progress'::"TaskStatus", 'review'::"TaskStatus")) AS todo_pending,
        (SELECT count(*) FROM "Notification" n
          WHERE n."userId" = $1 AND n."readAt" IS NULL) AS notifications,
        (SELECT count(*) FROM "User" u
          WHERE u."status" = 'online' AND u."accountStatus" = 'active') AS online_now,
        (SELECT count(*) FROM "User" u
          WHERE u."accountStatus" = 'active' AND u."deletedAt" IS NULL) AS online_total"#;

fn unavailable(erro: &sqlx::Error) -> StatsStoreError {
    StatsStoreError::Unavailable(erro.to_string())
}

/// Estatísticas no Postgres.
#[derive(Clone)]
pub struct StatsStore {
    pool: PgPool,
}

impl StatsStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl StatsRepository for StatsStore {
    fn dashboard(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Dashboard, StatsStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linha = sqlx::query(PAINEL)
                .bind(&user_id)
                .fetch_one(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            Ok(Dashboard {
                inbox: linha.get::<i64, _>("inbox"),
                inbox_unread: linha.get::<i64, _>("inbox_unread"),
                todo: linha.get::<i64, _>("todo"),
                todo_pending: linha.get::<i64, _>("todo_pending"),
                notifications: linha.get::<i64, _>("notifications"),
                online_now: linha.get::<i64, _>("online_now"),
                online_total: linha.get::<i64, _>("online_total"),
            })
        })
    }
}
