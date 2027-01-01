//! Documentos no Postgres (#962).

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Document, DocumentAck, DocumentFilter, DocumentKind, DocumentRepository, DocumentScope,
    DocumentStoreError, NewDocument,
};
use sqlx::FromRow;
use sqlx::postgres::PgPool;
use time::{OffsetDateTime, PrimitiveDateTime};

/// As colunas do documento, como `DocumentRow` as espera.
///
/// `kind` e `scope` saem como texto: o `FromRow` lê `String` e a conversão para o
/// enum do domínio recusa valor desconhecido em vez de adivinhar. Uma consulta por
/// uso, literal: o `sqlx` recusa SQL montado em tempo de execução.
const DOCUMENTO: &str = r#"SELECT d."id" AS id, d."title" AS title, d."kind"::text AS kind,
        d."scope"::text AS scope, d."subjectId" AS subject_id,
        d."attachmentId" AS attachment_id, d."version" AS version,
        d."validFrom" AS valid_from, d."expiresAt" AS expires_at,
        d."confidential" AS confidential, d."requiresAck" AS requires_ack,
        d."createdById" AS created_by_id, d."createdAt" AS created_at,
        d."updatedAt" AS updated_at
    FROM "Document" d
    WHERE d."id" = $1"#;

/// A listagem, filtrada.
///
/// O que vence primeiro vem primeiro; sem vencimento fica no fim, e o mais novo
/// desempata — a tela não pode mudar de ordem entre duas requisições.
const LISTA: &str = r#"SELECT d."id" AS id, d."title" AS title, d."kind"::text AS kind,
        d."scope"::text AS scope, d."subjectId" AS subject_id,
        d."attachmentId" AS attachment_id, d."version" AS version,
        d."validFrom" AS valid_from, d."expiresAt" AS expires_at,
        d."confidential" AS confidential, d."requiresAck" AS requires_ack,
        d."createdById" AS created_by_id, d."createdAt" AS created_at,
        d."updatedAt" AS updated_at
    FROM "Document" d
    WHERE ($1::text IS NULL OR d."scope" = $1::text::"DocumentScope")
      AND ($2::text IS NULL OR d."kind" = $2::text::"DocumentKind")
      AND ($3::timestamp IS NULL OR d."expiresAt" <= $3)
      AND ($4::text IS NULL OR d."subjectId" = $4)
    ORDER BY d."expiresAt" ASC NULLS LAST, d."createdAt" DESC"#;

/// Os documentos com pedido de aceite para a pessoa.
const MEUS_PEDIDOS: &str = r#"SELECT d."id" AS id, d."title" AS title, d."kind"::text AS kind,
        d."scope"::text AS scope, d."subjectId" AS subject_id,
        d."attachmentId" AS attachment_id, d."version" AS version,
        d."validFrom" AS valid_from, d."expiresAt" AS expires_at,
        d."confidential" AS confidential, d."requiresAck" AS requires_ack,
        d."createdById" AS created_by_id, d."createdAt" AS created_at,
        d."updatedAt" AS updated_at
    FROM "Document" d
    WHERE EXISTS (SELECT 1 FROM "DocumentAck" a
                  WHERE a."documentId" = d."id" AND a."userId" = $1)
    ORDER BY d."expiresAt" ASC NULLS LAST, d."createdAt" DESC"#;

/// Os que vencem até o instante dado, do mais urgente para o menos.
const EXPIRANDO: &str = r#"SELECT d."id" AS id, d."title" AS title, d."kind"::text AS kind,
        d."scope"::text AS scope, d."subjectId" AS subject_id,
        d."attachmentId" AS attachment_id, d."version" AS version,
        d."validFrom" AS valid_from, d."expiresAt" AS expires_at,
        d."confidential" AS confidential, d."requiresAck" AS requires_ack,
        d."createdById" AS created_by_id, d."createdAt" AS created_at,
        d."updatedAt" AS updated_at
    FROM "Document" d
    WHERE d."expiresAt" IS NOT NULL
      AND d."expiresAt" >= $1
      AND d."expiresAt" <= $2
    ORDER BY d."expiresAt" ASC"#;

/// Linha crua do documento.
#[derive(Debug, FromRow)]
struct DocumentRow {
    id: String,
    title: String,
    kind: String,
    scope: String,
    subject_id: Option<String>,
    attachment_id: String,
    version: i32,
    valid_from: Option<PrimitiveDateTime>,
    expires_at: Option<PrimitiveDateTime>,
    confidential: bool,
    requires_ack: bool,
    created_by_id: String,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
}

impl DocumentRow {
    fn into_documento(self) -> Result<Document, DocumentStoreError> {
        let kind = DocumentKind::from_db(&self.kind).ok_or_else(|| {
            DocumentStoreError::Unavailable(format!(
                "tipo de documento desconhecido: {}",
                self.kind
            ))
        })?;
        let scope = DocumentScope::from_db(&self.scope).ok_or_else(|| {
            DocumentStoreError::Unavailable(format!("escopo desconhecido: {}", self.scope))
        })?;

        Ok(Document {
            id: self.id,
            title: self.title,
            kind,
            scope,
            subject_id: self.subject_id,
            attachment_id: self.attachment_id,
            version: self.version,
            valid_from: self.valid_from.map(PrimitiveDateTime::assume_utc),
            expires_at: self.expires_at.map(PrimitiveDateTime::assume_utc),
            confidential: self.confidential,
            requires_ack: self.requires_ack,
            created_by_id: self.created_by_id,
            created_at: self.created_at.assume_utc(),
            updated_at: self.updated_at.assume_utc(),
        })
    }
}

/// Linha crua do pedido de aceite.
#[derive(Debug, FromRow)]
struct AckRow {
    document_id: String,
    user_id: String,
    version: i32,
    requested_at: PrimitiveDateTime,
    acked_at: Option<PrimitiveDateTime>,
}

impl AckRow {
    fn into_ack(self) -> DocumentAck {
        DocumentAck {
            document_id: self.document_id,
            user_id: self.user_id,
            version: self.version,
            requested_at: self.requested_at.assume_utc(),
            acked_at: self.acked_at.map(PrimitiveDateTime::assume_utc),
        }
    }
}

fn unavailable(erro: &sqlx::Error) -> DocumentStoreError {
    DocumentStoreError::Unavailable(erro.to_string())
}

/// Documentos no Postgres.
#[derive(Clone)]
pub struct DocumentStore {
    pool: PgPool,
}

impl DocumentStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    async fn carregar(&self, id: &str) -> Result<Document, DocumentStoreError> {
        let linha: Option<DocumentRow> = sqlx::query_as(DOCUMENTO)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

        match linha {
            Some(linha) => linha.into_documento(),
            None => Err(DocumentStoreError::NotFound),
        }
    }
}

impl DocumentRepository for DocumentStore {
    fn create(
        &self,
        novo: &NewDocument,
    ) -> Pin<Box<dyn Future<Output = Result<Document, DocumentStoreError>> + Send + '_>> {
        let novo = novo.clone();

        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Document" ("id", "title", "kind", "scope", "subjectId",
                       "attachmentId", "version", "validFrom", "expiresAt", "confidential",
                       "requiresAck", "createdById", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2::"DocumentKind", $3::"DocumentScope",
                       $4, $5, 1, $6, $7, $8, $9, $10, $11, $11)
                   RETURNING "id""#,
            )
            .bind(&novo.title)
            .bind(novo.kind.as_str())
            .bind(novo.scope.as_str())
            .bind(&novo.subject_id)
            .bind(&novo.attachment_id)
            .bind(novo.valid_from)
            .bind(novo.expires_at)
            .bind(novo.confidential)
            .bind(novo.requires_ack)
            .bind(&novo.created_by_id)
            .bind(novo.now)
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            self.carregar(&id).await
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Document>, DocumentStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<DocumentRow> = sqlx::query_as(DOCUMENTO)
                .bind(&id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linha.map(DocumentRow::into_documento).transpose()
        })
    }

    fn list(
        &self,
        filtro: &DocumentFilter,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Document>, DocumentStoreError>> + Send + '_>> {
        let filtro = filtro.clone();

        Box::pin(async move {
            let linhas: Vec<DocumentRow> = sqlx::query_as(LISTA)
                .bind(filtro.scope.map(DocumentScope::as_str))
                .bind(filtro.kind.map(DocumentKind::as_str))
                .bind(filtro.expires_before)
                .bind(&filtro.subject_id)
                .fetch_all(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linhas
                .into_iter()
                .map(DocumentRow::into_documento)
                .collect()
        })
    }

    fn save_metadata(
        &self,
        documento: &Document,
    ) -> Pin<Box<dyn Future<Output = Result<Document, DocumentStoreError>> + Send + '_>> {
        let documento = documento.clone();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "Document"
                   SET "title" = $2, "kind" = $3::"DocumentKind", "validFrom" = $4,
                       "expiresAt" = $5, "confidential" = $6, "requiresAck" = $7,
                       "updatedAt" = $8
                   WHERE "id" = $1"#,
            )
            .bind(&documento.id)
            .bind(&documento.title)
            .bind(documento.kind.as_str())
            .bind(documento.valid_from)
            .bind(documento.expires_at)
            .bind(documento.confidential)
            .bind(documento.requires_ack)
            .bind(documento.updated_at)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            self.carregar(&documento.id).await
        })
    }

    fn bump_version(
        &self,
        id: &str,
        attachment_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Document, DocumentStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let attachment_id = attachment_id.to_owned();

        Box::pin(async move {
            // O aceite das versões anteriores fica na tabela: é a prova de que a pessoa
            // leu o que valia antes. Quem está pendente é só quem não leu a versão nova.
            let alteradas = sqlx::query(
                r#"UPDATE "Document"
                   SET "version" = "version" + 1, "attachmentId" = $2, "updatedAt" = $3
                   WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(&attachment_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?
            .rows_affected();

            if alteradas == 0 {
                return Err(DocumentStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn request_ack(
        &self,
        id: &str,
        version: i32,
        user_ids: &[String],
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), DocumentStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let user_ids = user_ids.to_vec();

        Box::pin(async move {
            if user_ids.is_empty() {
                return Ok(());
            }

            // Pedir de novo para quem já foi pedido não duplica nem zera o aceite que já
            // existe: o `ON CONFLICT` deixa a linha como está.
            sqlx::query(
                r#"INSERT INTO "DocumentAck" ("documentId", "userId", "version", "requestedAt")
                   SELECT $1, pessoa, $2, $3 FROM unnest($4::text[]) AS pessoa
                   ON CONFLICT ("documentId", "userId", "version") DO NOTHING"#,
            )
            .bind(&id)
            .bind(version)
            .bind(now)
            .bind(&user_ids)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(())
        })
    }

    fn ack(
        &self,
        id: &str,
        version: i32,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), DocumentStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let user_id = user_id.to_owned();

        Box::pin(async move {
            // Ler sem pedido também vale: o pedido é conveniência da tela, não a condição
            // para a prova existir. E repetir não reescreve o instante da primeira leitura.
            sqlx::query(
                r#"INSERT INTO "DocumentAck" ("documentId", "userId", "version", "requestedAt", "ackedAt")
                   VALUES ($1, $2, $3, $4, $4)
                   ON CONFLICT ("documentId", "userId", "version")
                   DO UPDATE SET "ackedAt" = COALESCE("DocumentAck"."ackedAt", EXCLUDED."ackedAt")"#,
            )
            .bind(&id)
            .bind(&user_id)
            .bind(version)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(())
        })
    }

    fn acks(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<DocumentAck>, DocumentStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            let linhas: Vec<AckRow> = sqlx::query_as(
                r#"SELECT a."documentId" AS document_id, a."userId" AS user_id,
                       a."version" AS version, a."requestedAt" AS requested_at,
                       a."ackedAt" AS acked_at
                   FROM "DocumentAck" a
                   WHERE a."documentId" = $1
                   ORDER BY a."version" DESC, a."userId" ASC"#,
            )
            .bind(&id)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(linhas.into_iter().map(AckRow::into_ack).collect())
        })
    }

    fn pending_ids(
        &self,
        user_id: &str,
        document_ids: &[String],
    ) -> Pin<Box<dyn Future<Output = Result<Vec<String>, DocumentStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let document_ids = document_ids.to_vec();

        Box::pin(async move {
            let ids: Vec<(String,)> = sqlx::query_as(
                r#"SELECT DISTINCT a."documentId"
                   FROM "DocumentAck" a
                   JOIN "Document" d ON d."id" = a."documentId" AND d."version" = a."version"
                   WHERE a."userId" = $1 AND a."ackedAt" IS NULL AND a."documentId" = ANY($2)"#,
            )
            .bind(&user_id)
            .bind(&document_ids)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(ids.into_iter().map(|(id,)| id).collect())
        })
    }

    fn has_request(
        &self,
        document_id: &str,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, DocumentStoreError>> + Send + '_>> {
        let document_id = document_id.to_owned();
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let (existe,): (bool,) = sqlx::query_as(
                r#"SELECT EXISTS (
                       SELECT 1 FROM "DocumentAck" a
                       JOIN "Document" d ON d."id" = a."documentId" AND d."version" = a."version"
                       WHERE a."documentId" = $1 AND a."userId" = $2
                   )"#,
            )
            .bind(&document_id)
            .bind(&user_id)
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(existe)
        })
    }

    fn list_for_user(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Document>, DocumentStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<DocumentRow> = sqlx::query_as(MEUS_PEDIDOS)
                .bind(&user_id)
                .fetch_all(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linhas
                .into_iter()
                .map(DocumentRow::into_documento)
                .collect()
        })
    }

    fn expiring(
        &self,
        until: OffsetDateTime,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Document>, DocumentStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<DocumentRow> = sqlx::query_as(EXPIRANDO)
                .bind(now)
                .bind(until)
                .fetch_all(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linhas
                .into_iter()
                .map(DocumentRow::into_documento)
                .collect()
        })
    }
}
