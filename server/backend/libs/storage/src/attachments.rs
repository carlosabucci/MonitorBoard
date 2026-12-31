//! Anexo no Postgres: o registro do arquivo, não o binário.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Attachment, AttachmentRepository, AttachmentStoreError, NewAttachment, Purpose,
};
use sqlx::FromRow;
use sqlx::postgres::PgPool;
use time::{OffsetDateTime, PrimitiveDateTime};

/// Um anexo pelo id.
///
/// SQL literal, e não montado: `sqlx` recusa string dinâmica, e a lista de colunas
/// é curta o bastante para viver aqui.
const ANEXO: &str = r#"SELECT "id" AS id, "ownerId" AS owner_id, "purpose"::text AS purpose,
        "key" AS key, "filename" AS filename, "contentType" AS content_type,
        "byteSize" AS byte_size, "sha256" AS sha256, "createdAt" AS created_at,
        "completedAt" AS completed_at, "deletedAt" AS deleted_at
    FROM "Attachment"
    WHERE "id" = $1"#;

/// Linha crua do anexo.
#[derive(Debug, FromRow)]
struct AttachmentRow {
    id: String,
    owner_id: String,
    purpose: String,
    key: String,
    filename: String,
    content_type: String,
    byte_size: i32,
    sha256: Option<String>,
    created_at: PrimitiveDateTime,
    completed_at: Option<PrimitiveDateTime>,
    deleted_at: Option<PrimitiveDateTime>,
}

impl AttachmentRow {
    fn into_attachment(self) -> Result<Attachment, AttachmentStoreError> {
        let purpose = Purpose::from_db(&self.purpose).ok_or_else(|| {
            AttachmentStoreError::Unavailable(format!("propósito desconhecido: {}", self.purpose))
        })?;

        Ok(Attachment {
            id: self.id,
            owner_id: self.owner_id,
            purpose,
            key: self.key,
            filename: self.filename,
            content_type: self.content_type,
            byte_size: i64::from(self.byte_size),
            sha256: self.sha256,
            created_at: self.created_at.assume_utc(),
            completed_at: self.completed_at.map(PrimitiveDateTime::assume_utc),
            deleted_at: self.deleted_at.map(PrimitiveDateTime::assume_utc),
        })
    }
}

fn unavailable(erro: &sqlx::Error) -> AttachmentStoreError {
    AttachmentStoreError::Unavailable(erro.to_string())
}

/// Anexo no Postgres.
#[derive(Clone)]
pub struct AttachmentStore {
    pool: PgPool,
}

impl AttachmentStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    async fn carregar(&self, id: &str) -> Result<Attachment, AttachmentStoreError> {
        let linha: Option<AttachmentRow> = sqlx::query_as(ANEXO)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

        match linha {
            Some(linha) => linha.into_attachment(),
            None => Err(AttachmentStoreError::NotFound),
        }
    }
}

impl AttachmentRepository for AttachmentStore {
    fn create(
        &self,
        novo: NewAttachment,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Attachment, AttachmentStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Attachment"
                       ("id", "ownerId", "purpose", "key", "filename", "contentType", "byteSize", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2::"AttachmentPurpose", $3, $4, $5, $6, $7)
                   RETURNING "id""#,
            )
            .bind(&novo.owner_id)
            .bind(novo.purpose.as_str())
            .bind(&novo.key)
            .bind(&novo.filename)
            .bind(&novo.content_type)
            .bind(i32::try_from(novo.byte_size).unwrap_or(i32::MAX))
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            self.carregar(&id).await
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Attachment, AttachmentStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move { self.carregar(&id).await })
    }

    fn complete(
        &self,
        id: &str,
        sha256: &str,
        byte_size: i64,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Attachment, AttachmentStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let sha256 = sha256.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "Attachment"
                   SET "sha256" = $2, "byteSize" = $3, "completedAt" = $4
                   WHERE "id" = $1 AND "completedAt" IS NULL AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(&sha256)
            .bind(i32::try_from(byte_size).unwrap_or(i32::MAX))
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            if resultado.rows_affected() == 0 {
                // Ou não existe, ou já foi completado: a linha diz qual dos dois.
                let existe = self.carregar(&id).await?;

                return if existe.esta_completo() {
                    Err(AttachmentStoreError::Conflict)
                } else {
                    Err(AttachmentStoreError::NotFound)
                };
            }

            self.carregar(&id).await
        })
    }

    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), AttachmentStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "Attachment" SET "deletedAt" = $2
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            if resultado.rows_affected() == 0 {
                return Err(AttachmentStoreError::NotFound);
            }

            Ok(())
        })
    }
}
