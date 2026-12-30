//! Time no Postgres: os membros, os contadores e os comentários da pessoa.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    CommentAuthor, NewPersonComment, PersonComment, Presence, TeamMember, TeamRepository,
    TeamStats, TeamStoreError,
};
use sqlx::postgres::PgPool;
use sqlx::{FromRow, Row};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Os membros ativos, em ordem de nome.
///
/// A presença sai como texto porque é enum no banco e o domínio guarda o nome.
const MEMBROS: &str = r#"SELECT u."id" AS id, u."name" AS name, u."initials" AS initials,
        u."dept" AS dept, u."avatarGradient" AS avatar_gradient, u."avatarUrl" AS avatar_url,
        u."status"::text AS status, u."roleName"::text AS role_name,
        u."lastLoginAt" AS last_login_at, u."email" AS email, u."createdAt" AS created_at
    FROM "User" u
    WHERE u."accountStatus" = 'active' AND u."deletedAt" IS NULL
    ORDER BY u."name" ASC"#;

/// Os comentários da pessoa, com quem escreveu achatado.
const COMENTARIOS: &str = r#"SELECT c."id" AS id, c."body" AS body, c."createdAt" AS created_at,
        a."id" AS author_id, a."name" AS author_name, a."initials" AS author_initials,
        a."avatarGradient" AS author_avatar_gradient, a."avatarUrl" AS author_avatar_url
    FROM "PersonComment" c
    LEFT JOIN "User" a ON a."id" = c."authorId"
    WHERE c."subjectId" = $1
    ORDER BY c."createdAt" DESC"#;

/// Um comentário pelo id, com quem escreveu.
const COMENTARIO: &str = r#"SELECT c."id" AS id, c."body" AS body, c."createdAt" AS created_at,
        a."id" AS author_id, a."name" AS author_name, a."initials" AS author_initials,
        a."avatarGradient" AS author_avatar_gradient, a."avatarUrl" AS author_avatar_url
    FROM "PersonComment" c
    LEFT JOIN "User" a ON a."id" = c."authorId"
    WHERE c."id" = $1"#;

/// Linha crua do membro.
#[derive(Debug, FromRow)]
struct MemberRow {
    id: String,
    name: String,
    initials: String,
    dept: String,
    avatar_gradient: String,
    avatar_url: Option<String>,
    status: String,
    role_name: String,
    last_login_at: Option<PrimitiveDateTime>,
    email: String,
    created_at: PrimitiveDateTime,
}

impl MemberRow {
    fn into_member(self) -> Result<TeamMember, TeamStoreError> {
        let status = Presence::from_db(&self.status).ok_or_else(|| {
            TeamStoreError::Unavailable(format!("presença desconhecida: {}", self.status))
        })?;

        Ok(TeamMember {
            id: self.id,
            name: self.name,
            initials: self.initials,
            dept: self.dept,
            avatar_gradient: self.avatar_gradient,
            avatar_url: self.avatar_url,
            status,
            role_name: self.role_name,
            last_login_at: self.last_login_at.map(PrimitiveDateTime::assume_utc),
            email: self.email,
            created_at: self.created_at.assume_utc(),
        })
    }
}

/// Linha crua do comentário.
#[derive(Debug, FromRow)]
struct CommentRow {
    id: String,
    body: String,
    created_at: PrimitiveDateTime,
    author_id: Option<String>,
    author_name: Option<String>,
    author_initials: Option<String>,
    author_avatar_gradient: Option<String>,
    author_avatar_url: Option<String>,
}

impl CommentRow {
    fn into_comment(self) -> PersonComment {
        let author = match (self.author_id, self.author_name) {
            (Some(id), Some(name)) => Some(CommentAuthor {
                id,
                name,
                initials: self.author_initials.unwrap_or_default(),
                avatar_gradient: self.author_avatar_gradient.unwrap_or_default(),
                avatar_url: self.author_avatar_url,
            }),
            _outro => None,
        };

        PersonComment {
            id: self.id,
            body: self.body,
            created_at: self.created_at.assume_utc(),
            author,
        }
    }
}

fn unavailable(erro: &sqlx::Error) -> TeamStoreError {
    TeamStoreError::Unavailable(erro.to_string())
}

/// Time no Postgres.
#[derive(Clone)]
pub struct TeamStore {
    pool: PgPool,
}

impl TeamStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl TeamRepository for TeamStore {
    fn members(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<TeamMember>, TeamStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<MemberRow> = sqlx::query_as(MEMBROS)
                .fetch_all(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linhas.into_iter().map(MemberRow::into_member).collect()
        })
    }

    fn stats(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<TeamStats, TeamStoreError>> + Send + '_>> {
        Box::pin(async move {
            // Um SELECT só: cinco idas ao banco para cinco contadores dava janela
            // para os números discordarem entre si.
            let linha = sqlx::query(
                r#"SELECT
                       count(*) FILTER (WHERE "accountStatus" = 'active' AND "deletedAt" IS NULL) AS total,
                       count(*) FILTER (WHERE "accountStatus" = 'active' AND "status" = 'online') AS online,
                       count(*) FILTER (WHERE "accountStatus" = 'active' AND "status" = 'away') AS away,
                       count(*) FILTER (WHERE "accountStatus" = 'active' AND "status" = 'offline') AS offline,
                       count(*) FILTER (WHERE "accountStatus" = 'active' AND "roleName" = 'pending') AS pending
                   FROM "User""#,
            )
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(TeamStats {
                total: linha.get::<i64, _>("total"),
                online: linha.get::<i64, _>("online"),
                away: linha.get::<i64, _>("away"),
                offline: linha.get::<i64, _>("offline"),
                pending: linha.get::<i64, _>("pending"),
            })
        })
    }

    fn person_exists(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, TeamStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<(String,)> = sqlx::query_as(
                r#"SELECT "id" FROM "User" WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(linha.is_some())
        })
    }

    fn comments(
        &self,
        subject_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PersonComment>, TeamStoreError>> + Send + '_>> {
        let subject_id = subject_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<CommentRow> = sqlx::query_as(COMENTARIOS)
                .bind(&subject_id)
                .fetch_all(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            Ok(linhas.into_iter().map(CommentRow::into_comment).collect())
        })
    }

    fn create_comment(
        &self,
        novo: NewPersonComment,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<PersonComment, TeamStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "PersonComment" ("id", "subjectId", "authorId", "body", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $4)
                   RETURNING "id""#,
            )
            .bind(&novo.subject_id)
            .bind(&novo.author_id)
            .bind(&novo.body)
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            let linha: Option<CommentRow> = sqlx::query_as(COMENTARIO)
                .bind(&id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linha
                .map(CommentRow::into_comment)
                .ok_or(TeamStoreError::NotFound)
        })
    }

    fn set_status(
        &self,
        id: &str,
        status: Presence,
    ) -> Pin<Box<dyn Future<Output = Result<(), TeamStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado =
                sqlx::query(r#"UPDATE "User" SET "status" = $2::"UserStatus" WHERE "id" = $1"#)
                    .bind(&id)
                    .bind(status.as_str())
                    .execute(&self.pool)
                    .await
                    .map_err(|erro| unavailable(&erro))?;

            if resultado.rows_affected() == 0 {
                return Err(TeamStoreError::NotFound);
            }

            Ok(())
        })
    }
}
