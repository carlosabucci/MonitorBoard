//! Convites sobre o Postgres: o `InviteCode` do Prisma, com os mesmos nomes.
//!
//! A unicidade do código é da chave primária, não de uma checagem antes do insert:
//! a corrida entre dois inserts é o caso real, e a constraint é quem decide. A
//! revogação em lote e a limpeza são um `UPDATE`/`DELETE` só, com a condição de
//! estado no `WHERE`, para não revogar nem apagar o que já foi usado.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    InviteRecord, InviteRepository, InviteStats, InviteStoreError, InviteUser,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Todos os convites, do mais novo para o mais antigo.
const LISTAR: &str = r#"SELECT
        i."code"       AS code,
        i."expiresAt"  AS expires_at,
        i."usedAt"     AS used_at,
        i."revokedAt"  AS revoked_at,
        i."note"       AS note,
        i."createdAt"  AS created_at,
        c."id"         AS created_by_id,
        c."name"       AS created_by_name,
        c."email"      AS created_by_email,
        u."id"         AS used_by_id,
        u."name"       AS used_by_name,
        u."email"      AS used_by_email
    FROM "InviteCode" i
    LEFT JOIN "User" c ON c."id" = i."createdById"
    LEFT JOIN "User" u ON u."id" = i."usedById"
    ORDER BY i."createdAt" DESC"#;

/// Um convite pelo código.
const BUSCAR: &str = r#"SELECT
        i."code"       AS code,
        i."expiresAt"  AS expires_at,
        i."usedAt"     AS used_at,
        i."revokedAt"  AS revoked_at,
        i."note"       AS note,
        i."createdAt"  AS created_at,
        c."id"         AS created_by_id,
        c."name"       AS created_by_name,
        c."email"      AS created_by_email,
        u."id"         AS used_by_id,
        u."name"       AS used_by_name,
        u."email"      AS used_by_email
    FROM "InviteCode" i
    LEFT JOIN "User" c ON c."id" = i."createdById"
    LEFT JOIN "User" u ON u."id" = i."usedById"
    WHERE i."code" = $1"#;

/// Linha crua do convite.
#[derive(Debug, FromRow)]
struct InviteRow {
    code: String,
    expires_at: PrimitiveDateTime,
    used_at: Option<PrimitiveDateTime>,
    revoked_at: Option<PrimitiveDateTime>,
    note: Option<String>,
    created_at: Option<PrimitiveDateTime>,
    created_by_id: Option<String>,
    created_by_name: Option<String>,
    created_by_email: Option<String>,
    used_by_id: Option<String>,
    used_by_name: Option<String>,
    used_by_email: Option<String>,
}

impl InviteRow {
    fn into_record(self) -> InviteRecord {
        let criador = match (
            self.created_by_id,
            self.created_by_name,
            self.created_by_email,
        ) {
            (Some(id), Some(name), Some(email)) => Some(InviteUser { id, name, email }),
            _outro => None,
        };
        let usuario = match (self.used_by_id, self.used_by_name, self.used_by_email) {
            (Some(id), Some(name), Some(email)) => Some(InviteUser { id, name, email }),
            _outro => None,
        };

        InviteRecord {
            code: self.code,
            expires_at: self.expires_at.assume_utc(),
            used_at: self.used_at.map(PrimitiveDateTime::assume_utc),
            revoked_at: self.revoked_at.map(PrimitiveDateTime::assume_utc),
            note: self.note,
            created_at: self.created_at.map(PrimitiveDateTime::assume_utc),
            created_by: criador,
            used_by: usuario,
        }
    }
}

/// Os números da tela, numa linha.
#[derive(Debug, FromRow)]
struct StatsRow {
    total: i64,
    active: i64,
    used: i64,
    revoked: i64,
    expired: i64,
}

/// Convites no Postgres.
#[derive(Clone)]
pub struct InviteStore {
    pool: PgPool,
}

impl InviteStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl InviteRepository for InviteStore {
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<InviteRecord>, InviteStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<InviteRow> = sqlx::query_as(LISTAR)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(InviteRow::into_record).collect())
        })
    }

    fn find(
        &self,
        code: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<InviteRecord>, InviteStoreError>> + Send + '_>>
    {
        let code = code.to_owned();

        Box::pin(async move {
            let linha: Option<InviteRow> = sqlx::query_as(BUSCAR)
                .bind(code)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linha.map(InviteRow::into_record))
        })
    }

    fn create(
        &self,
        code: &str,
        expires_at: OffsetDateTime,
        note: Option<&str>,
        created_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), InviteStoreError>> + Send + '_>> {
        let code = code.to_owned();
        let note = note.map(str::to_owned);
        let created_by = created_by.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "InviteCode" ("code", "expiresAt", "note", "createdAt", "createdById")
                   VALUES ($1, $2, $3, $4, $5)"#,
            )
            .bind(code)
            .bind(expires_at)
            .bind(note)
            .bind(now)
            .bind(created_by)
            .execute(&self.pool)
            .await
            .map_err(|error| {
                if is_unique_violation(&error) {
                    InviteStoreError::Duplicate
                } else {
                    unavailable(&error)
                }
            })?;

            Ok(())
        })
    }

    fn revoke(
        &self,
        code: &str,
        revoked_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, InviteStoreError>> + Send + '_>> {
        let code = code.to_owned();
        let revoked_by = revoked_by.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "InviteCode"
                   SET "revokedAt" = $2,
                       "revokedById" = $3
                   WHERE "code" = $1
                     AND "usedAt" IS NULL
                     AND "revokedAt" IS NULL"#,
            )
            .bind(code)
            .bind(now)
            .bind(revoked_by)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(resultado.rows_affected() > 0)
        })
    }

    fn revoke_all(
        &self,
        revoked_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, InviteStoreError>> + Send + '_>> {
        let revoked_by = revoked_by.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "InviteCode"
                   SET "revokedAt" = $1,
                       "revokedById" = $2
                   WHERE "usedAt" IS NULL
                     AND "revokedAt" IS NULL
                     AND "expiresAt" > $1"#,
            )
            .bind(now)
            .bind(revoked_by)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(resultado.rows_affected())
        })
    }

    fn cleanup(
        &self,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, InviteStoreError>> + Send + '_>> {
        Box::pin(async move {
            let resultado = sqlx::query(
                r#"DELETE FROM "InviteCode"
                   WHERE "usedAt" IS NULL
                     AND "revokedAt" IS NULL
                     AND "expiresAt" < $1"#,
            )
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(resultado.rows_affected())
        })
    }

    fn stats(
        &self,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<InviteStats, InviteStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linha: StatsRow = sqlx::query_as(
                r#"SELECT
                       count(*)                                                              AS total,
                       count(*) FILTER (WHERE "usedAt" IS NULL AND "revokedAt" IS NULL
                                          AND "expiresAt" > $1)                              AS active,
                       count(*) FILTER (WHERE "usedAt" IS NOT NULL)                          AS used,
                       count(*) FILTER (WHERE "revokedAt" IS NOT NULL)                       AS revoked,
                       count(*) FILTER (WHERE "usedAt" IS NULL AND "revokedAt" IS NULL
                                          AND "expiresAt" <= $1)                             AS expired
                   FROM "InviteCode""#,
            )
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(InviteStats {
                total: linha.total,
                active: linha.active,
                used: linha.used,
                revoked: linha.revoked,
                expired: linha.expired,
            })
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> InviteStoreError {
    InviteStoreError::Unavailable(error.to_string())
}

/// Se o erro é a violação da chave primária do código.
fn is_unique_violation(error: &sqlx::Error) -> bool {
    matches!(
        error,
        sqlx::Error::Database(banco) if banco.code().as_deref() == Some("23505")
    )
}
