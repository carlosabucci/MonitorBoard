//! OKRs sobre o Postgres: cinco consultas diretas, sem agregado.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{NewOkr, Okr, OkrChange, OkrRepository, OkrStoreError};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// As colunas do OKR.
///
/// É macro para caber no `concat!`: o `query_as` do sqlx 0.9 só aceita SQL literal.
macro_rules! colunas {
    () => {
        r#"o."id"         AS id,
        o."title"      AS title,
        o."description" AS description,
        o."progress"   AS progress,
        o."colorClass" AS color_class,
        o."quarter"    AS quarter,
        o."year"       AS year,
        o."projectId"  AS project_id,
        o."scope"      AS scope,
        o."createdAt"  AS created_at,
        o."updatedAt"  AS updated_at"#
    };
}

/// Todos os OKRs, do maior progresso para o menor.
const LISTAR: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "OKR" o
    ORDER BY o."progress" DESC"#
);

/// Um OKR pelo id.
const BUSCAR: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "OKR" o
    WHERE o."id" = $1"#
);

/// Linha crua do OKR.
#[derive(Debug, FromRow)]
struct OkrRow {
    id: String,
    title: String,
    description: Option<String>,
    progress: i32,
    color_class: String,
    quarter: String,
    year: i32,
    project_id: Option<String>,
    scope: Option<String>,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
}

impl OkrRow {
    fn into_okr(self) -> Okr {
        Okr {
            id: self.id,
            title: self.title,
            description: self.description,
            progress: self.progress,
            color_class: self.color_class,
            quarter: self.quarter,
            year: self.year,
            project_id: self.project_id,
            scope: self.scope,
            created_at: self.created_at.assume_utc(),
            updated_at: self.updated_at.assume_utc(),
        }
    }
}

/// OKRs no Postgres.
#[derive(Clone)]
pub struct OkrStore {
    pool: PgPool,
}

impl OkrStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Um OKR pelo id.
    async fn carregar(&self, id: &str) -> Result<Okr, OkrStoreError> {
        let linha: Option<OkrRow> = sqlx::query_as(BUSCAR)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => Ok(linha.into_okr()),
            None => Err(OkrStoreError::NotFound),
        }
    }
}

impl OkrRepository for OkrStore {
    fn list(&self) -> Pin<Box<dyn Future<Output = Result<Vec<Okr>, OkrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<OkrRow> = sqlx::query_as(LISTAR)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(OkrRow::into_okr).collect())
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Okr>, OkrStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            match self.carregar(&id).await {
                Ok(okr) => Ok(Some(okr)),
                Err(OkrStoreError::NotFound) => Ok(None),
                Err(outro) => Err(outro),
            }
        })
    }

    fn create(
        &self,
        novo: NewOkr,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Okr, OkrStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "OKR"
                       ("id", "title", "description", "progress", "colorClass", "quarter", "year",
                        "projectId", "scope", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
                   RETURNING "id""#,
            )
            .bind(&novo.title)
            .bind(novo.description.as_deref())
            .bind(novo.progress)
            .bind(&novo.color_class)
            .bind(&novo.quarter)
            .bind(novo.year)
            .bind(novo.project_id.as_deref())
            .bind(novo.scope.as_deref())
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            self.carregar(&id).await
        })
    }

    fn update(
        &self,
        id: &str,
        change: OkrChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Okr, OkrStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "OKR"
                   SET "title"       = COALESCE($2, "title"),
                       "description" = COALESCE($3, "description"),
                       "progress"    = COALESCE($4, "progress"),
                       "colorClass"  = COALESCE($5, "colorClass"),
                       "quarter"     = COALESCE($6, "quarter"),
                       "year"        = COALESCE($7, "year"),
                       "projectId"   = COALESCE($8, "projectId"),
                       "scope"       = COALESCE($9, "scope"),
                       "updatedAt"   = $10
                   WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(change.title)
            .bind(change.description)
            .bind(change.progress)
            .bind(change.color_class)
            .bind(change.quarter)
            .bind(change.year)
            .bind(change.project_id)
            .bind(change.scope)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(OkrStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), OkrStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(r#"DELETE FROM "OKR" WHERE "id" = $1"#)
                .bind(&id)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(OkrStoreError::NotFound);
            }

            Ok(())
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> OkrStoreError {
    OkrStoreError::Unavailable(error.to_string())
}
