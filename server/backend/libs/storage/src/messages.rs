//! Mensagens sobre o Postgres: a caixa de entrada, as enviadas, o aviso para todos.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Message, MessageRecipient, MessageRepository, MessageSender, MessageStoreError, MessageView,
    NewMessage,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Quantas linhas cada pasta devolve, o mesmo `take: 100` do Nest.
const LIMITE: i64 = 100;

/// As colunas da mensagem.
macro_rules! mensagem {
    ($alias:literal) => {
        concat!(
            $alias,
            r#""id"          AS id,
            "#,
            $alias,
            r#""subject"     AS subject,
            "#,
            $alias,
            r#""body"        AS body,
            "#,
            $alias,
            r#""senderId"    AS sender_id,
            "#,
            $alias,
            r#""recipientId" AS recipient_id,
            "#,
            $alias,
            r#""isBroadcast" AS is_broadcast,
            "#,
            $alias,
            r#""senderDeleted" AS sender_deleted,
            "#,
            $alias,
            r#""readAt"      AS read_at,
            "#,
            $alias,
            r#""starredAt"   AS starred_at,
            "#,
            $alias,
            r#""archivedAt"  AS archived_at,
            "#,
            $alias,
            r#""deletedAt"   AS deleted_at,
            "#,
            $alias,
            r#""createdAt"   AS created_at,
            "#,
            $alias,
            r#""updatedAt"   AS updated_at"#
        )
    };
}

/// As colunas de quem enviou, no recorte do Nest.
macro_rules! remetente {
    () => {
        r#"u."id"             AS sender_id_col,
        u."name"           AS sender_name,
        u."initials"       AS sender_initials,
        u."avatarGradient" AS sender_avatar_gradient,
        u."roleName"::text AS sender_role_name,
        u."dept"           AS sender_dept"#
    };
}

/// As colunas de quem recebeu, no recorte das enviadas.
macro_rules! destinatario {
    () => {
        r#"r."id"             AS recipient_id_col,
        r."name"           AS recipient_name,
        r."initials"       AS recipient_initials,
        r."avatarGradient" AS recipient_avatar_gradient,
        r."roleName"::text  AS recipient_role_name,
        r."dept"::text      AS recipient_dept"#
    };
}

/// A caixa de entrada: as diretas para a pessoa e os avisos dos outros.
///
/// As tres consultas trazem os dois recortes de pessoa, mesmo quando a tela nao usa um
/// deles: o `FromRow` exige a coluna presente, e `Option<T>` aceita nulo, nao ausencia.
/// Sem o `LEFT JOIN` do destinatario aqui, a caixa de entrada respondia 503.
const INBOX: &str = concat!(
    r#"SELECT "#,
    mensagem!("m."),
    ", ",
    remetente!(),
    ", ",
    destinatario!(),
    r#"
    FROM "Message" m
    JOIN "User" u ON u."id" = m."senderId"
    LEFT JOIN "User" r ON r."id" = m."recipientId"
    WHERE (m."recipientId" = $1 AND m."deletedAt" IS NULL)
       OR (m."isBroadcast" AND m."deletedAt" IS NULL AND m."senderId" <> $1)
    ORDER BY m."createdAt" DESC
    LIMIT $2 OFFSET $3"#
);

/// As enviadas pela pessoa, menos as que ela apagou da própria caixa.
const ENVIADAS: &str = concat!(
    r#"SELECT "#,
    mensagem!("m."),
    ", ",
    remetente!(),
    ", ",
    destinatario!(),
    r#"
    FROM "Message" m
    LEFT JOIN "User" u ON u."id" = m."senderId"
    LEFT JOIN "User" r ON r."id" = m."recipientId"
    WHERE m."senderId" = $1 AND m."senderDeleted" = false
    ORDER BY m."createdAt" DESC
    LIMIT $2"#
);

/// Uma mensagem pelo id, com remetente e destinatário.
const BUSCAR: &str = concat!(
    r#"SELECT "#,
    mensagem!("m."),
    ", ",
    remetente!(),
    ", ",
    destinatario!(),
    r#"
    FROM "Message" m
    JOIN "User" u ON u."id" = m."senderId"
    LEFT JOIN "User" r ON r."id" = m."recipientId"
    WHERE m."id" = $1"#
);

/// Quantas da caixa de entrada ainda não foram lidas.
const NAO_LIDAS: &str = r#"SELECT count(*)
FROM "Message" m
WHERE (m."recipientId" = $1 AND m."readAt" IS NULL AND m."deletedAt" IS NULL)
   OR (m."isBroadcast" AND m."readAt" IS NULL AND m."deletedAt" IS NULL AND m."senderId" <> $1)"#;

/// Linha crua da mensagem, com os dois recortes de pessoa opcionais.
#[derive(Debug, FromRow)]
struct MessageRow {
    id: String,
    subject: String,
    body: String,
    sender_id: String,
    recipient_id: Option<String>,
    is_broadcast: bool,
    sender_deleted: bool,
    read_at: Option<PrimitiveDateTime>,
    starred_at: Option<PrimitiveDateTime>,
    archived_at: Option<PrimitiveDateTime>,
    deleted_at: Option<PrimitiveDateTime>,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
    sender_id_col: Option<String>,
    sender_name: Option<String>,
    sender_initials: Option<String>,
    sender_avatar_gradient: Option<String>,
    sender_role_name: Option<String>,
    sender_dept: Option<String>,
    recipient_id_col: Option<String>,
    recipient_name: Option<String>,
    recipient_initials: Option<String>,
    recipient_avatar_gradient: Option<String>,
    recipient_role_name: Option<String>,
    recipient_dept: Option<String>,
}

impl MessageRow {
    fn into_view(self) -> MessageView {
        let sender = match (self.sender_id_col, self.sender_name, self.sender_initials) {
            (Some(id), Some(name), Some(initials)) => Some(MessageSender {
                id,
                name,
                initials,
                avatar_gradient: self.sender_avatar_gradient.unwrap_or_default(),
                role_name: self.sender_role_name.unwrap_or_default(),
                dept: self.sender_dept.unwrap_or_default(),
            }),
            _ => None,
        };

        let recipient = match (
            self.recipient_id_col,
            self.recipient_name,
            self.recipient_initials,
        ) {
            (Some(id), Some(name), Some(initials)) => Some(MessageRecipient {
                id,
                name,
                initials,
                avatar_gradient: self.recipient_avatar_gradient.unwrap_or_default(),
                role_name: self.recipient_role_name.unwrap_or_default(),
                dept: self.recipient_dept.unwrap_or_default(),
            }),
            _ => None,
        };

        MessageView {
            message: Message {
                id: self.id,
                subject: self.subject,
                body: self.body,
                sender_id: self.sender_id,
                recipient_id: self.recipient_id,
                is_broadcast: self.is_broadcast,
                sender_deleted: self.sender_deleted,
                read_at: self.read_at.map(PrimitiveDateTime::assume_utc),
                starred_at: self.starred_at.map(PrimitiveDateTime::assume_utc),
                archived_at: self.archived_at.map(PrimitiveDateTime::assume_utc),
                deleted_at: self.deleted_at.map(PrimitiveDateTime::assume_utc),
                created_at: self.created_at.assume_utc(),
                updated_at: self.updated_at.assume_utc(),
            },
            sender,
            recipient,
        }
    }
}

/// Mensagens no Postgres.
#[derive(Clone)]
pub struct MessageStore {
    pool: PgPool,
}

impl MessageStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Uma mensagem pelo id.
    async fn carregar(&self, id: &str) -> Result<MessageView, MessageStoreError> {
        let linha: Option<MessageRow> = sqlx::query_as(BUSCAR)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => Ok(linha.into_view()),
            None => Err(MessageStoreError::NotFound),
        }
    }
}

impl MessageRepository for MessageStore {
    fn inbox(
        &self,
        user_id: &str,
        limit: i64,
        offset: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<MessageView>, MessageStoreError>> + Send + '_>>
    {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<MessageRow> = sqlx::query_as(INBOX)
                .bind(&user_id)
                .bind(limit)
                .bind(offset)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(MessageRow::into_view).collect())
        })
    }

    fn sent(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<MessageView>, MessageStoreError>> + Send + '_>>
    {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<MessageRow> = sqlx::query_as(ENVIADAS)
                .bind(&user_id)
                .bind(LIMITE)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(MessageRow::into_view).collect())
        })
    }

    fn unread_count(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i64, MessageStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let (count,): (i64,) = sqlx::query_as(NAO_LIDAS)
                .bind(&user_id)
                .fetch_one(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(count)
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<MessageView>, MessageStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            match self.carregar(&id).await {
                Ok(mensagem) => Ok(Some(mensagem)),
                Err(MessageStoreError::NotFound) => Ok(None),
                Err(outro) => Err(outro),
            }
        })
    }

    fn user_exists(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, MessageStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let (existe,): (bool,) =
                sqlx::query_as(r#"SELECT EXISTS (SELECT 1 FROM "User" WHERE "id" = $1)"#)
                    .bind(&user_id)
                    .fetch_one(&self.pool)
                    .await
                    .map_err(|error| unavailable(&error))?;

            Ok(existe)
        })
    }

    fn create(
        &self,
        novo: NewMessage,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<MessageView, MessageStoreError>> + Send + '_>> {
        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Message"
                       ("id", "subject", "body", "senderId", "recipientId", "isBroadcast",
                        "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $6)
                   RETURNING "id""#,
            )
            .bind(&novo.subject)
            .bind(&novo.body)
            .bind(&novo.sender_id)
            .bind(novo.recipient_id.as_deref())
            .bind(novo.is_broadcast)
            .bind(now)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            self.carregar(&id).await
        })
    }

    fn create_broadcast(
        &self,
        novo: NewMessage,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<MessageView, MessageStoreError>> + Send + '_>> {
        Box::pin(async move {
            // Uma transação: o Nest grava a mensagem e as notificações no mesmo fluxo, e
            // aviso sem o sino é mensagem que ninguém vê.
            let mut transacao = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Message"
                       ("id", "subject", "body", "senderId", "recipientId", "isBroadcast",
                        "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, NULL, true, $4, $4)
                   RETURNING "id""#,
            )
            .bind(&novo.subject)
            .bind(&novo.body)
            .bind(&novo.sender_id)
            .bind(now)
            .fetch_one(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            // O título e o recorte do corpo são os do Nest: `📢 assunto` e os primeiros
            // 200 caracteres, para o sino não virar uma segunda cópia da mensagem.
            let titulo = format!("📢 {}", novo.subject);
            let resumo: String = novo.body.chars().take(200).collect();

            sqlx::query(
                r#"INSERT INTO "Notification"
                       ("id", "userId", "title", "body", "type", "icon", "iconBg", "iconColor",
                        "createdAt")
                   SELECT gen_random_uuid()::text, u."id", $1, $2, 'system', 'zap',
                          'var(--orange-tint)', 'var(--orange)', $3
                   FROM "User" u
                   WHERE u."deletedAt" IS NULL AND u."accountStatus" = 'active' AND u."id" <> $4"#,
            )
            .bind(&titulo)
            .bind(&resumo)
            .bind(now)
            .bind(&novo.sender_id)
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

    fn set_read(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            sqlx::query(r#"UPDATE "Message" SET "readAt" = $2, "updatedAt" = $2 WHERE "id" = $1"#)
                .bind(&id)
                .bind(now)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn toggle_star(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "Message"
                   SET "starredAt" = CASE WHEN "starredAt" IS NULL THEN $2 ELSE NULL END,
                       "updatedAt" = $2
                   WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn archive(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "Message" SET "archivedAt" = $2, "updatedAt" = $2 WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn soft_delete(
        &self,
        id: &str,
        by_sender: bool,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let sql = if by_sender {
                r#"UPDATE "Message" SET "senderDeleted" = true, "updatedAt" = $2 WHERE "id" = $1"#
            } else {
                r#"UPDATE "Message" SET "deletedAt" = $2, "updatedAt" = $2 WHERE "id" = $1"#
            };

            sqlx::query(sql)
                .bind(&id)
                .bind(now)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> MessageStoreError {
    MessageStoreError::Unavailable(error.to_string())
}
