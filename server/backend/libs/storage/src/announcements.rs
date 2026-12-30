//! Comunicados sobre o Postgres: as cinco consultas e a atividade da publicação.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Announcement, AnnouncementChange, AnnouncementRepository, AnnouncementStoreError,
    NewAnnouncement,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// A cor do ponto da atividade que a publicação cria, como no Nest.
const COR_DA_ATIVIDADE: &str = "var(--orange)";

/// As colunas do comunicado.
///
/// É macro para caber no `concat!`: o `query_as` do sqlx 0.9 só aceita SQL literal.
macro_rules! colunas {
    () => {
        r#"a."id"        AS id,
        a."title"     AS title,
        a."body"      AS body,
        a."tag"       AS tag,
        a."tagBg"     AS tag_bg,
        a."tagColor"  AS tag_color,
        a."pinned"    AS pinned,
        a."authorId"  AS author_id,
        a."createdAt" AS created_at,
        a."updatedAt" AS updated_at"#
    };
}

/// Todos os comunicados: fixados primeiro, depois os mais recentes.
const LISTAR: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "Announcement" a
    ORDER BY a."pinned" DESC, a."createdAt" DESC"#
);

/// Um comunicado pelo id.
const BUSCAR: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "Announcement" a
    WHERE a."id" = $1"#
);

/// Linha crua do comunicado.
#[derive(Debug, FromRow)]
struct AnnouncementRow {
    id: String,
    title: String,
    body: String,
    tag: String,
    tag_bg: String,
    tag_color: String,
    pinned: bool,
    author_id: Option<String>,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
}

impl AnnouncementRow {
    fn into_announcement(self) -> Announcement {
        Announcement {
            id: self.id,
            title: self.title,
            body: self.body,
            tag: self.tag,
            tag_bg: self.tag_bg,
            tag_color: self.tag_color,
            pinned: self.pinned,
            author_id: self.author_id,
            created_at: self.created_at.assume_utc(),
            updated_at: self.updated_at.assume_utc(),
        }
    }
}

/// Comunicados no Postgres.
#[derive(Clone)]
pub struct AnnouncementStore {
    pool: PgPool,
}

impl AnnouncementStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Um comunicado pelo id.
    async fn carregar(&self, id: &str) -> Result<Announcement, AnnouncementStoreError> {
        let linha: Option<AnnouncementRow> = sqlx::query_as(BUSCAR)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => Ok(linha.into_announcement()),
            None => Err(AnnouncementStoreError::NotFound),
        }
    }
}

impl AnnouncementRepository for AnnouncementStore {
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Announcement>, AnnouncementStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<AnnouncementRow> = sqlx::query_as(LISTAR)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(AnnouncementRow::into_announcement)
                .collect())
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<
        Box<dyn Future<Output = Result<Option<Announcement>, AnnouncementStoreError>> + Send + '_>,
    > {
        let id = id.to_owned();

        Box::pin(async move {
            match self.carregar(&id).await {
                Ok(comunicado) => Ok(Some(comunicado)),
                Err(AnnouncementStoreError::NotFound) => Ok(None),
                Err(outro) => Err(outro),
            }
        })
    }

    fn create(
        &self,
        novo: NewAnnouncement,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Announcement, AnnouncementStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            // Uma transação: o Nest grava o comunicado e a atividade no mesmo fluxo, e
            // comunicado publicado sem a linha de atividade é feed com buraco.
            let mut transacao = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Announcement"
                       ("id", "title", "body", "tag", "tagBg", "tagColor", "pinned", "authorId",
                        "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7, $8, $8)
                   RETURNING "id""#,
            )
            .bind(&novo.title)
            .bind(&novo.body)
            .bind(&novo.tag)
            .bind(&novo.tag_bg)
            .bind(&novo.tag_color)
            .bind(novo.pinned)
            .bind(&novo.author_id)
            .bind(now)
            .fetch_one(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            // O texto é o do Nest, com as chaves em volta do título e o título em
            // negrito pela lista de `boldParts`.
            let texto = format!("publicou o comunicado {{{}}}", novo.title);

            sqlx::query(
                r#"INSERT INTO "Activity"
                       ("id", "userId", "text", "boldParts", "dotColor", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2, ARRAY[$3]::TEXT[], $4, $5)"#,
            )
            .bind(&novo.author_id)
            .bind(&texto)
            .bind(&novo.title)
            .bind(COR_DA_ATIVIDADE)
            .bind(now)
            .execute(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            transacao
                .commit()
                .await
                .map_err(|error| unavailable(&error))?;

            self.carregar(&id).await
        })
    }

    fn update(
        &self,
        id: &str,
        change: AnnouncementChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Announcement, AnnouncementStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "Announcement"
                   SET "title"     = COALESCE($2, "title"),
                       "body"      = COALESCE($3, "body"),
                       "tag"       = COALESCE($4, "tag"),
                       "tagBg"     = COALESCE($5, "tagBg"),
                       "tagColor"  = COALESCE($6, "tagColor"),
                       "pinned"    = COALESCE($7, "pinned"),
                       "updatedAt" = $8
                   WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(change.title)
            .bind(change.body)
            .bind(change.tag)
            .bind(change.tag_bg)
            .bind(change.tag_color)
            .bind(change.pinned)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(AnnouncementStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), AnnouncementStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(r#"DELETE FROM "Announcement" WHERE "id" = $1"#)
                .bind(&id)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(AnnouncementStoreError::NotFound);
            }

            Ok(())
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> AnnouncementStoreError {
    AnnouncementStoreError::Unavailable(error.to_string())
}
