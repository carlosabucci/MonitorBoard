//! Auditoria sobre o Postgres: a lista paginada e o resumo da semana.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    AuditPage, AuditQuery, AuditRecord, AuditRepository, AuditStoreError, AuditSummary, AuditUser,
};
use serde_json::Value as Json;
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// A linha da trilha com quem fez.
const LISTAR: &str = r#"SELECT a."id"         AS id,
       a."userId"     AS user_id,
       a."action"::text AS action,
       a."resource"   AS resource,
       a."resourceId" AS resource_id,
       a."oldValue"   AS old_value,
       a."newValue"   AS new_value,
       a."ipAddress"  AS ip_address,
       a."userAgent"  AS user_agent,
       a."metadata"   AS metadata,
       a."createdAt"  AS created_at,
       u."id"         AS person_id,
       u."name"       AS person_name,
       u."email"      AS person_email,
       u."roleName"::text AS person_role_name
FROM "AuditLog" a
LEFT JOIN "User" u ON u."id" = a."userId"
WHERE ($1::text IS NULL OR a."userId" = $1)
  AND ($2::text IS NULL OR a."action" = $2::text::"AuditAction")
ORDER BY a."createdAt" DESC
LIMIT $3 OFFSET $4"#;

/// O total do mesmo filtro.
const CONTAR: &str = r#"SELECT count(*)
FROM "AuditLog" a
WHERE ($1::text IS NULL OR a."userId" = $1)
  AND ($2::text IS NULL OR a."action" = $2::text::"AuditAction")"#;

/// As quatro contagens do resumo.
const RESUMO: &str = r#"SELECT count(*) AS total,
       count(*) FILTER (WHERE a."action" = 'login'::"AuditAction") AS logins,
       count(*) FILTER (WHERE a."action" = 'role_change'::"AuditAction") AS role_changes,
       count(*) FILTER (
           WHERE a."action" IN ('finance_view'::"AuditAction", 'hr_view'::"AuditAction",
               'user_delete'::"AuditAction", 'user_suspend'::"AuditAction")
       ) AS sensitive
FROM "AuditLog" a
WHERE a."createdAt" >= $1"#;

/// Linha crua da trilha.
#[derive(Debug, FromRow)]
struct AuditRow {
    id: String,
    user_id: Option<String>,
    action: String,
    resource: Option<String>,
    resource_id: Option<String>,
    old_value: Option<Json>,
    new_value: Option<Json>,
    ip_address: Option<String>,
    user_agent: Option<String>,
    metadata: Option<Json>,
    created_at: PrimitiveDateTime,
    person_id: Option<String>,
    person_name: Option<String>,
    person_email: Option<String>,
    person_role_name: Option<String>,
}

impl AuditRow {
    fn into_record(self) -> AuditRecord {
        let user = match (self.person_id, self.person_name, self.person_email) {
            (Some(id), Some(name), Some(email)) => Some(AuditUser {
                id,
                name,
                email,
                role_name: self.person_role_name.unwrap_or_default(),
            }),
            _ => None,
        };

        AuditRecord {
            id: self.id,
            user_id: self.user_id,
            action: self.action,
            resource: self.resource,
            resource_id: self.resource_id,
            old_value: self.old_value,
            new_value: self.new_value,
            ip_address: self.ip_address,
            user_agent: self.user_agent,
            metadata: self.metadata,
            created_at: self.created_at.assume_utc(),
            user,
        }
    }
}

/// Linha do resumo.
#[derive(Debug, FromRow)]
struct SummaryRow {
    total: i64,
    logins: i64,
    role_changes: i64,
    sensitive: i64,
}

/// Auditoria no Postgres.
#[derive(Clone)]
pub struct AuditStore {
    pool: PgPool,
}

impl AuditStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl AuditRepository for AuditStore {
    fn list(
        &self,
        query: &AuditQuery,
        limit: i64,
        offset: i64,
    ) -> Pin<Box<dyn Future<Output = Result<AuditPage, AuditStoreError>> + Send + '_>> {
        let user_id = query.user_id.clone();
        let action = query.action.clone();

        Box::pin(async move {
            let linhas: Vec<AuditRow> = sqlx::query_as(LISTAR)
                .bind(user_id.as_deref())
                .bind(action.as_deref())
                .bind(limit)
                .bind(offset)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| AuditStoreError::Unavailable(error.to_string()))?;

            let (total,): (i64,) = sqlx::query_as(CONTAR)
                .bind(user_id.as_deref())
                .bind(action.as_deref())
                .fetch_one(&self.pool)
                .await
                .map_err(|error| AuditStoreError::Unavailable(error.to_string()))?;

            Ok((
                linhas.into_iter().map(AuditRow::into_record).collect(),
                total,
            ))
        })
    }

    fn summary(
        &self,
        since: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<AuditSummary, AuditStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linha: SummaryRow = sqlx::query_as(RESUMO)
                .bind(since)
                .fetch_one(&self.pool)
                .await
                .map_err(|error| AuditStoreError::Unavailable(error.to_string()))?;

            Ok(AuditSummary {
                total_last_week: linha.total,
                logins: linha.logins,
                role_changes: linha.role_changes,
                sensitive_actions: linha.sensitive,
            })
        })
    }
}
