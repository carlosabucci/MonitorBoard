//! Feedback sobre o Postgres: o relato com quem escreveu e a lista de acesso.
//!
//! A lista e a criação resolvem o autor na mesma consulta, por `JOIN` ou por CTE:
//! não há consulta depois da escrita para buscar a pessoa.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    AccessEntry, AccessUser, EligibleUser, Feedback, FeedbackAuthor, FeedbackRepository,
    FeedbackStoreError, FeedbackView, GrantedEntry, GrantedUser, NewFeedback,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Os feedbacks, do mais novo para o mais antigo, com quem escreveu.
const LISTA: &str = r#"SELECT f."id" AS id, f."title" AS title, f."description" AS description,
        f."type"::text AS kind, f."status"::text AS status, f."priority" AS priority,
        f."authorId" AS author_id, f."createdAt" AS created_at, f."updatedAt" AS updated_at,
        f."resolvedAt" AS resolved_at,
        a."id" AS author_key, a."name" AS author_name, a."initials" AS author_initials,
        a."avatarGradient" AS author_avatar_gradient
    FROM "Feedback" f
    JOIN "User" a ON a."id" = f."authorId"
    ORDER BY f."createdAt" DESC"#;

/// Um feedback pelo id, sem quem escreveu.
const UM: &str = r#"SELECT "id" AS id, "title" AS title, "description" AS description,
        "type"::text AS kind, "status"::text AS status, "priority" AS priority,
        "authorId" AS author_id, "createdAt" AS created_at, "updatedAt" AS updated_at,
        "resolvedAt" AS resolved_at
    FROM "Feedback"
    WHERE "id" = $1"#;

/// A lista de acesso, da concessão mais antiga para a mais nova.
const LISTA_DE_ACESSO: &str = r#"SELECT fa."id" AS id, fa."userId" AS user_id,
        fa."grantedBy" AS granted_by, fa."grantedAt" AS granted_at,
        u."id" AS user_key, u."name" AS user_name, u."email" AS user_email,
        u."initials" AS user_initials, u."roleName"::text AS user_role,
        u."avatarGradient" AS user_avatar_gradient
    FROM "FeedbackAccess" fa
    JOIN "User" u ON u."id" = fa."userId"
    ORDER BY fa."grantedAt" ASC"#;

/// Os usuários ativos, por nome, com a marca de quem já tem acesso.
const ELEGIVEIS: &str = r#"SELECT u."id" AS id, u."name" AS name, u."email" AS email,
        u."initials" AS initials, u."roleName"::text AS role_name,
        u."avatarGradient" AS avatar_gradient,
        (fa."id" IS NOT NULL) AS has_access
    FROM "User" u
    LEFT JOIN "FeedbackAccess" fa ON fa."userId" = u."id"
    WHERE u."accountStatus" = 'active'::"AccountStatus"
    ORDER BY u."name" ASC"#;

/// Linha crua do feedback com o autor achatado.
#[derive(Debug, FromRow)]
struct ViewRow {
    id: String,
    title: String,
    description: String,
    kind: String,
    status: String,
    priority: String,
    author_id: String,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
    resolved_at: Option<PrimitiveDateTime>,
    author_key: String,
    author_name: String,
    author_initials: String,
    author_avatar_gradient: String,
}

impl From<ViewRow> for FeedbackView {
    fn from(row: ViewRow) -> Self {
        Self {
            feedback: Feedback {
                id: row.id,
                title: row.title,
                description: row.description,
                kind: row.kind,
                status: row.status,
                priority: row.priority,
                author_id: row.author_id,
                created_at: row.created_at.assume_utc(),
                updated_at: row.updated_at.assume_utc(),
                resolved_at: row.resolved_at.map(PrimitiveDateTime::assume_utc),
            },
            author: FeedbackAuthor {
                id: row.author_key,
                name: row.author_name,
                initials: row.author_initials,
                avatar_gradient: row.author_avatar_gradient,
            },
        }
    }
}

/// Linha crua do feedback sem o autor.
#[derive(Debug, FromRow)]
struct FeedbackRow {
    id: String,
    title: String,
    description: String,
    kind: String,
    status: String,
    priority: String,
    author_id: String,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
    resolved_at: Option<PrimitiveDateTime>,
}

impl From<FeedbackRow> for Feedback {
    fn from(row: FeedbackRow) -> Self {
        Self {
            id: row.id,
            title: row.title,
            description: row.description,
            kind: row.kind,
            status: row.status,
            priority: row.priority,
            author_id: row.author_id,
            created_at: row.created_at.assume_utc(),
            updated_at: row.updated_at.assume_utc(),
            resolved_at: row.resolved_at.map(PrimitiveDateTime::assume_utc),
        }
    }
}

/// Linha crua da concessão com a pessoa, com o cargo.
#[derive(Debug, FromRow)]
struct AccessRow {
    id: String,
    user_id: String,
    granted_by: String,
    granted_at: PrimitiveDateTime,
    user_key: String,
    user_name: String,
    user_email: String,
    user_initials: String,
    user_role: String,
    user_avatar_gradient: String,
}

impl From<AccessRow> for AccessEntry {
    fn from(row: AccessRow) -> Self {
        Self {
            id: row.id,
            user_id: row.user_id,
            granted_by: row.granted_by,
            granted_at: row.granted_at.assume_utc(),
            user: AccessUser {
                id: row.user_key,
                name: row.user_name,
                email: row.user_email,
                initials: row.user_initials,
                role_name: row.user_role,
                avatar_gradient: row.user_avatar_gradient,
            },
        }
    }
}

/// Linha crua da concessão recém-criada: a pessoa vai sem o cargo.
#[derive(Debug, FromRow)]
struct GrantedRow {
    id: String,
    user_id: String,
    granted_by: String,
    granted_at: PrimitiveDateTime,
    user_key: String,
    user_name: String,
    user_email: String,
    user_initials: String,
    user_avatar_gradient: String,
}

impl From<GrantedRow> for GrantedEntry {
    fn from(row: GrantedRow) -> Self {
        Self {
            id: row.id,
            user_id: row.user_id,
            granted_by: row.granted_by,
            granted_at: row.granted_at.assume_utc(),
            user: GrantedUser {
                id: row.user_key,
                name: row.user_name,
                email: row.user_email,
                initials: row.user_initials,
                avatar_gradient: row.user_avatar_gradient,
            },
        }
    }
}

/// Linha crua do usuário elegível.
#[derive(Debug, FromRow)]
struct EligibleRow {
    id: String,
    name: String,
    email: String,
    initials: String,
    role_name: String,
    avatar_gradient: String,
    has_access: bool,
}

impl From<EligibleRow> for EligibleUser {
    fn from(row: EligibleRow) -> Self {
        Self {
            user: AccessUser {
                id: row.id,
                name: row.name,
                email: row.email,
                initials: row.initials,
                role_name: row.role_name,
                avatar_gradient: row.avatar_gradient,
            },
            has_access: row.has_access,
        }
    }
}

/// O feedback e a lista de acesso no Postgres.
#[derive(Debug, Clone)]
pub struct FeedbackStore {
    pool: PgPool,
}

impl FeedbackStore {
    /// O adaptador sobre um pool.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

/// Falha de banco virando falha do domínio.
fn unavailable(error: &sqlx::Error) -> FeedbackStoreError {
    FeedbackStoreError::Unavailable(error.to_string())
}

impl FeedbackRepository for FeedbackStore {
    fn has_access(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, FeedbackStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let (existe,): (bool,) = sqlx::query_as(
                r#"SELECT EXISTS (SELECT 1 FROM "FeedbackAccess" WHERE "userId" = $1)"#,
            )
            .bind(user_id)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(existe)
        })
    }

    fn access_list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<AccessEntry>, FeedbackStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<AccessRow> = sqlx::query_as(LISTA_DE_ACESSO)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(AccessEntry::from).collect())
        })
    }

    fn eligible_users(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<EligibleUser>, FeedbackStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<EligibleRow> = sqlx::query_as(ELEGIVEIS)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(EligibleUser::from).collect())
        })
    }

    fn user_exists(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, FeedbackStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let (existe,): (bool,) =
                sqlx::query_as(r#"SELECT EXISTS (SELECT 1 FROM "User" WHERE "id" = $1)"#)
                    .bind(id)
                    .fetch_one(&self.pool)
                    .await
                    .map_err(|error| unavailable(&error))?;

            Ok(existe)
        })
    }

    fn find_access(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<AccessEntry>, FeedbackStoreError>> + Send + '_>>
    {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linha: Option<AccessRow> = sqlx::query_as(
                r#"SELECT fa."id" AS id, fa."userId" AS user_id, fa."grantedBy" AS granted_by,
                    fa."grantedAt" AS granted_at,
                    u."id" AS user_key, u."name" AS user_name, u."email" AS user_email,
                    u."initials" AS user_initials, u."roleName"::text AS user_role,
                    u."avatarGradient" AS user_avatar_gradient
                FROM "FeedbackAccess" fa
                JOIN "User" u ON u."id" = fa."userId"
                WHERE fa."userId" = $1"#,
            )
            .bind(user_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linha.map(AccessEntry::from))
        })
    }

    fn grant(
        &self,
        user_id: &str,
        granted_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<GrantedEntry, FeedbackStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let granted_by = granted_by.to_owned();

        Box::pin(async move {
            let linha: GrantedRow = sqlx::query_as(
                r#"WITH nova AS (
                    INSERT INTO "FeedbackAccess" ("id", "userId", "grantedBy", "grantedAt")
                    VALUES (gen_random_uuid()::text, $1, $2, $3)
                    RETURNING "id", "userId", "grantedBy", "grantedAt"
                )
                SELECT n."id" AS id, n."userId" AS user_id, n."grantedBy" AS granted_by,
                    n."grantedAt" AS granted_at,
                    u."id" AS user_key, u."name" AS user_name, u."email" AS user_email,
                    u."initials" AS user_initials, u."avatarGradient" AS user_avatar_gradient
                FROM nova n
                JOIN "User" u ON u."id" = n."userId""#,
            )
            .bind(user_id)
            .bind(granted_by)
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(GrantedEntry::from(linha))
        })
    }

    fn revoke(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), FeedbackStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            sqlx::query(r#"DELETE FROM "FeedbackAccess" WHERE "userId" = $1"#)
                .bind(user_id)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<FeedbackView>, FeedbackStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<ViewRow> = sqlx::query_as(LISTA)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(FeedbackView::from).collect())
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Feedback>, FeedbackStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<FeedbackRow> = sqlx::query_as(UM)
                .bind(id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linha.map(Feedback::from))
        })
    }

    fn create(
        &self,
        novo: NewFeedback,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<FeedbackView, FeedbackStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linha: ViewRow = sqlx::query_as(r#"WITH novo AS (
                    INSERT INTO "Feedback"
                        ("id", "title", "description", "type", "status", "priority",
                         "authorId", "createdAt", "updatedAt")
                    VALUES (gen_random_uuid()::text, $1, $2, $3::"FeedbackType", 'open', $4, $5, $6, $6)
                    RETURNING "id", "title", "description", "type", "status", "priority",
                        "authorId", "createdAt", "updatedAt", "resolvedAt"
                )
                SELECT n."id" AS id, n."title" AS title, n."description" AS description,
                    n."type"::text AS kind, n."status"::text AS status, n."priority" AS priority,
                    n."authorId" AS author_id, n."createdAt" AS created_at,
                    n."updatedAt" AS updated_at, n."resolvedAt" AS resolved_at,
                    a."id" AS author_key, a."name" AS author_name,
                    a."initials" AS author_initials,
                    a."avatarGradient" AS author_avatar_gradient
                FROM novo n
                JOIN "User" a ON a."id" = n."authorId""#)
            .bind(novo.title)
            .bind(novo.description)
            .bind(novo.kind)
            .bind(novo.priority)
            .bind(novo.author_id)
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(FeedbackView::from(linha))
        })
    }

    fn update_status(
        &self,
        id: &str,
        status: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Feedback, FeedbackStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let status = status.to_owned();

        Box::pin(async move {
            let linha: Option<FeedbackRow> = sqlx::query_as(
                r#"UPDATE "Feedback"
                SET "status" = $2::"FeedbackStatus",
                    "resolvedAt" = CASE WHEN $2 = 'resolved' THEN $3 ELSE NULL END,
                    "updatedAt" = $3
                WHERE "id" = $1
                RETURNING "id" AS id, "title" AS title, "description" AS description,
                    "type"::text AS kind, "status"::text AS status, "priority" AS priority,
                    "authorId" AS author_id, "createdAt" AS created_at,
                    "updatedAt" AS updated_at, "resolvedAt" AS resolved_at"#,
            )
            .bind(id)
            .bind(status)
            .bind(now)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            linha
                .map(Feedback::from)
                .ok_or(FeedbackStoreError::NotFound)
        })
    }

    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), FeedbackStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            sqlx::query(r#"DELETE FROM "Feedback" WHERE "id" = $1"#)
                .bind(id)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}
