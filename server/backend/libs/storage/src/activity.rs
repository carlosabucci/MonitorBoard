//! Atividade sobre o Postgres: uma consulta, com o autor por `LEFT JOIN`.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{Activity, ActivityRepository, ActivityStoreError, ActivityUser};
use sqlx::{FromRow, PgPool};
use time::PrimitiveDateTime;

/// As últimas atividades, da mais recente para a mais antiga, com o autor.
const LISTAR: &str = r#"SELECT a."id"        AS id,
       a."text"      AS text,
       a."boldParts" AS bold_parts,
       a."dotColor"  AS dot_color,
       a."createdAt" AS created_at,
       u."id"             AS user_id,
       u."name"           AS user_name,
       u."initials"       AS user_initials,
       u."avatarGradient" AS user_avatar_gradient
FROM "Activity" a
LEFT JOIN "User" u ON u."id" = a."userId"
ORDER BY a."createdAt" DESC
LIMIT $1"#;

/// Linha crua da atividade.
#[derive(Debug, FromRow)]
struct ActivityRow {
    id: String,
    text: String,
    bold_parts: Vec<String>,
    dot_color: String,
    created_at: PrimitiveDateTime,
    user_id: Option<String>,
    user_name: Option<String>,
    user_initials: Option<String>,
    user_avatar_gradient: Option<String>,
}

impl ActivityRow {
    fn into_activity(self) -> Activity {
        let user = match (self.user_id, self.user_name, self.user_initials) {
            (Some(id), Some(name), Some(initials)) => Some(ActivityUser {
                id,
                name,
                initials,
                avatar_gradient: self.user_avatar_gradient.unwrap_or_default(),
            }),
            _ => None,
        };

        Activity {
            id: self.id,
            text: self.text,
            bold_parts: self.bold_parts,
            dot_color: self.dot_color,
            created_at: self.created_at.assume_utc(),
            user,
        }
    }
}

/// Atividade no Postgres.
#[derive(Clone)]
pub struct ActivityStore {
    pool: PgPool,
}

impl ActivityStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl ActivityRepository for ActivityStore {
    fn list(
        &self,
        limit: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Activity>, ActivityStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<ActivityRow> = sqlx::query_as(LISTAR)
                .bind(limit)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| ActivityStoreError::Unavailable(error.to_string()))?;

            Ok(linhas.into_iter().map(ActivityRow::into_activity).collect())
        })
    }
}
