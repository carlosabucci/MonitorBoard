//! Calendário sobre o Postgres: uma consulta por lista, com criador e participantes.
//!
//! Os participantes vêm de um `json_agg` correlacionado na mesma consulta do evento:
//! nada de buscar participantes por evento depois. A criação grava o evento e os
//! participantes numa transação só; as notificações e a atividade são escritas pelo
//! serviço, depois, como o Nest faz.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    CalendarActivity, CalendarEvent, CalendarEventChange, CalendarEventType, CalendarFeed,
    CalendarNotification, CalendarParticipant, CalendarPerson, CalendarRepository,
    CalendarStoreError, NewCalendarEvent,
};
use serde_json::Value;
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// As colunas do evento, mais o criador e os participantes agregados.
///
/// É macro para caber no `concat!` das duas consultas: o `query_as` do sqlx 0.9 só
/// aceita SQL literal, então a lista de colunas aparece uma vez e vira literal em
/// cada consulta.
macro_rules! colunas {
    () => {
        r#"e."id"            AS id,
        e."title"         AS title,
        e."description"   AS description,
        e."date"          AS date,
        e."time"          AS time,
        e."endTime"       AS end_time,
        e."color"         AS color,
        e."type"::text    AS event_type,
        e."createdAt"     AS created_at,
        e."updatedAt"     AS updated_at,
        json_build_object(
            'id', c."id",
            'name', c."name",
            'initials', c."initials"
        ) AS creator,
        COALESCE((
            SELECT json_agg(json_build_object(
                       'id', u."id",
                       'name', u."name",
                       'initials', u."initials",
                       'avatarGradient', u."avatarGradient"
                   ) ORDER BY a."id")
            FROM "CalendarEventAttendee" a
            JOIN "User" u ON u."id" = a."userId"
            WHERE a."eventId" = e."id"
        ), '[]'::json) AS attendees"#
    };
}

/// Os eventos vivos em que o usuário é criador ou participante, na ordem do app.
const LISTAR_DO_USUARIO: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "CalendarEvent" e
    JOIN "User" c ON c."id" = e."creatorId"
    WHERE e."deletedAt" IS NULL
      AND (
          e."creatorId" = $1
          OR EXISTS (
              SELECT 1 FROM "CalendarEventAttendee" a
              WHERE a."eventId" = e."id" AND a."userId" = $1
          )
      )
    ORDER BY e."date" ASC, e."time" ASC, e."id" ASC"#
);

/// Um evento vivo pelo id.
const BUSCAR: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "CalendarEvent" e
    JOIN "User" c ON c."id" = e."creatorId"
    WHERE e."id" = $1 AND e."deletedAt" IS NULL"#
);

/// Linha crua do evento.
#[derive(Debug, FromRow)]
struct CalendarRow {
    id: String,
    title: String,
    description: Option<String>,
    date: String,
    time: Option<String>,
    end_time: Option<String>,
    color: String,
    event_type: String,
    created_at: Option<PrimitiveDateTime>,
    updated_at: Option<PrimitiveDateTime>,
    creator: Option<Value>,
    attendees: Value,
}

impl CalendarRow {
    fn into_event(self) -> Result<CalendarEvent, CalendarStoreError> {
        let event_type = CalendarEventType::from_db(&self.event_type).ok_or_else(|| {
            CalendarStoreError::Unavailable(format!("tipo desconhecido: {}", self.event_type))
        })?;

        let creator: Option<CalendarPerson> =
            serde_json::from_value(self.creator.unwrap_or(Value::Null)).map_err(|error| {
                CalendarStoreError::Unavailable(format!("criador invalido: {error}"))
            })?;

        let attendees: Vec<CalendarParticipant> =
            serde_json::from_value(self.attendees).map_err(|error| {
                CalendarStoreError::Unavailable(format!("participantes invalidos: {error}"))
            })?;

        Ok(CalendarEvent {
            id: self.id,
            title: self.title,
            description: self.description,
            date: self.date,
            time: self.time,
            end_time: self.end_time,
            color: self.color,
            event_type,
            created_at: self.created_at.map(PrimitiveDateTime::assume_utc),
            updated_at: self.updated_at.map(PrimitiveDateTime::assume_utc),
            creator,
            attendees,
        })
    }
}

/// Eventos do calendário no Postgres.
#[derive(Clone)]
pub struct CalendarStore {
    pool: PgPool,
}

impl CalendarStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Um evento pelo id.
    async fn carregar(&self, id: &str) -> Result<CalendarEvent, CalendarStoreError> {
        let linha: Option<CalendarRow> = sqlx::query_as(BUSCAR)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => linha.into_event(),
            None => Err(CalendarStoreError::NotFound),
        }
    }
}

impl CalendarRepository for CalendarStore {
    fn list_for_user(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<CalendarEvent>, CalendarStoreError>> + Send + '_>>
    {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<CalendarRow> = sqlx::query_as(LISTAR_DO_USUARIO)
                .bind(&user_id)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            linhas
                .into_iter()
                .map(CalendarRow::into_event)
                .collect::<Result<Vec<_>, _>>()
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<CalendarEvent>, CalendarStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            match self.carregar(&id).await {
                Ok(evento) => Ok(Some(evento)),
                Err(CalendarStoreError::NotFound) => Ok(None),
                Err(outro) => Err(outro),
            }
        })
    }

    fn active_user_ids(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<String>, CalendarStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<(String,)> =
                sqlx::query_as(r#"SELECT "id" FROM "User" WHERE "deletedAt" IS NULL"#)
                    .fetch_all(&self.pool)
                    .await
                    .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(|(id,)| id).collect())
        })
    }

    fn create_feed(
        &self,
        user_id: &str,
        token: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<CalendarFeed, CalendarStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let token = token.to_owned();

        Box::pin(async move {
            let mut tx = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            // Pedir de novo rotaciona: o endereço antigo para de valer no mesmo instante.
            sqlx::query(
                r#"UPDATE "CalendarFeed" SET "revokedAt" = $2
                   WHERE "userId" = $1 AND "revokedAt" IS NULL"#,
            )
            .bind(&user_id)
            .bind(now)
            .execute(&mut *tx)
            .await
            .map_err(|error| unavailable(&error))?;

            let linha: (String, PrimitiveDateTime, Option<PrimitiveDateTime>) = sqlx::query_as(
                r#"INSERT INTO "CalendarFeed" ("id", "userId", "token", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3)
                   RETURNING "id", "createdAt", "revokedAt""#,
            )
            .bind(&user_id)
            .bind(&token)
            .bind(now)
            .fetch_one(&mut *tx)
            .await
            .map_err(|error| unavailable(&error))?;

            tx.commit().await.map_err(|error| unavailable(&error))?;

            Ok(CalendarFeed {
                id: linha.0,
                user_id,
                token,
                created_at: linha.1.assume_utc(),
                revoked_at: linha.2.map(PrimitiveDateTime::assume_utc),
            })
        })
    }

    fn find_feed(
        &self,
        token: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<CalendarFeed>, CalendarStoreError>> + Send + '_>>
    {
        let token = token.to_owned();

        Box::pin(async move {
            let linha: Option<(
                String,
                String,
                String,
                PrimitiveDateTime,
                Option<PrimitiveDateTime>,
            )> = sqlx::query_as(
                r#"SELECT "id", "userId", "token", "createdAt", "revokedAt"
                       FROM "CalendarFeed"
                       WHERE "token" = $1 AND "revokedAt" IS NULL"#,
            )
            .bind(&token)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linha.map(|linha| CalendarFeed {
                id: linha.0,
                user_id: linha.1,
                token: linha.2,
                created_at: linha.3.assume_utc(),
                revoked_at: linha.4.map(PrimitiveDateTime::assume_utc),
            }))
        })
    }

    fn revoke_feed(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, CalendarStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let alteradas = sqlx::query(
                r#"UPDATE "CalendarFeed" SET "revokedAt" = $2
                   WHERE "userId" = $1 AND "revokedAt" IS NULL"#,
            )
            .bind(&user_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?
            .rows_affected();

            Ok(alteradas > 0)
        })
    }

    fn create(
        &self,
        novo: NewCalendarEvent,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<CalendarEvent, CalendarStoreError>> + Send + '_>> {
        Box::pin(async move {
            let mut transacao = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "CalendarEvent"
                       ("id", "title", "description", "date", "time", "endTime", "color", "type", "creatorId", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $6, $7::"CalendarEventType", $8, $9, $9)
                   RETURNING "id""#,
            )
            .bind(&novo.title)
            .bind(novo.description.as_deref())
            .bind(&novo.date)
            .bind(novo.time.as_deref())
            .bind(novo.end_time.as_deref())
            .bind(&novo.color)
            .bind(novo.event_type.as_str())
            .bind(&novo.creator_id)
            .bind(now)
            .fetch_one(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            for participante in &novo.attendee_ids {
                sqlx::query(
                    r#"INSERT INTO "CalendarEventAttendee" ("id", "eventId", "userId")
                       VALUES (gen_random_uuid()::text, $1, $2)
                       ON CONFLICT ("eventId", "userId") DO NOTHING"#,
                )
                .bind(&id)
                .bind(participante)
                .execute(&mut *transacao)
                .await
                .map_err(|error| unavailable(&error))?;
            }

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
        change: CalendarEventChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<CalendarEvent, CalendarStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "CalendarEvent"
                   SET "title"       = COALESCE($2, "title"),
                       "description" = COALESCE($3, "description"),
                       "date"        = COALESCE($4, "date"),
                       "time"        = COALESCE($5, "time"),
                       "endTime"     = COALESCE($6, "endTime"),
                       "color"       = COALESCE($7, "color"),
                       "type"        = COALESCE($8::"CalendarEventType", "type"),
                       "updatedAt"   = $9
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(change.title)
            .bind(change.description)
            .bind(change.date)
            .bind(change.time)
            .bind(change.end_time)
            .bind(change.color)
            .bind(change.event_type.map(CalendarEventType::as_str))
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(CalendarStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "CalendarEvent"
                   SET "deletedAt" = $2,
                       "updatedAt" = $2
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(CalendarStoreError::NotFound);
            }

            Ok(())
        })
    }

    fn notify(
        &self,
        notification: CalendarNotification,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>> {
        Box::pin(async move {
            if notification.user_ids.is_empty() {
                return Ok(());
            }

            sqlx::query(
                r#"INSERT INTO "Notification"
                       ("id", "userId", "title", "body", "icon", "iconBg", "iconColor",
                        "calendarEventId", "type", "isNew", "createdAt")
                   SELECT gen_random_uuid()::text, destino, $2, $3, $4, $5, $6, $7, 'calendar', true, $8
                   FROM unnest($1::text[]) AS destino"#,
            )
            .bind(&notification.user_ids)
            .bind(&notification.title)
            .bind(&notification.body)
            .bind(&notification.icon)
            .bind(&notification.icon_bg)
            .bind(&notification.icon_color)
            .bind(&notification.event_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn clear_notifications(
        &self,
        event_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>> {
        let event_id = event_id.to_owned();

        Box::pin(async move {
            sqlx::query(r#"DELETE FROM "Notification" WHERE "calendarEventId" = $1"#)
                .bind(&event_id)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn cancel_event(
        &self,
        event_id: &str,
        notification: CalendarNotification,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>> {
        let event_id = event_id.to_owned();

        Box::pin(async move {
            // Uma transação para as três escritas: apagar as notificações antigas, criar a
            // de cancelamento e fazer o soft delete. Fora dela, uma falha no meio deixaria
            // o evento removido sem o aviso de cancelamento (#466).
            let mut transacao = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            sqlx::query(r#"DELETE FROM "Notification" WHERE "calendarEventId" = $1"#)
                .bind(&event_id)
                .execute(&mut *transacao)
                .await
                .map_err(|error| unavailable(&error))?;

            if !notification.user_ids.is_empty() {
                sqlx::query(
                    r#"INSERT INTO "Notification"
                           ("id", "userId", "title", "body", "icon", "iconBg", "iconColor",
                            "calendarEventId", "type", "isNew", "createdAt")
                       SELECT gen_random_uuid()::text, destino, $2, $3, $4, $5, $6, $7, 'calendar', true, $8
                       FROM unnest($1::text[]) AS destino"#,
                )
                .bind(&notification.user_ids)
                .bind(&notification.title)
                .bind(&notification.body)
                .bind(&notification.icon)
                .bind(&notification.icon_bg)
                .bind(&notification.icon_color)
                .bind(&notification.event_id)
                .bind(now)
                .execute(&mut *transacao)
                .await
                .map_err(|error| unavailable(&error))?;
            }

            let resultado = sqlx::query(
                r#"UPDATE "CalendarEvent"
                   SET "deletedAt" = $2,
                       "updatedAt" = $2
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&event_id)
            .bind(now)
            .execute(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(CalendarStoreError::NotFound);
            }

            transacao
                .commit()
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn record_activity(
        &self,
        activity: CalendarActivity,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), CalendarStoreError>> + Send + '_>> {
        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "Activity"
                       ("id", "userId", "text", "boldParts", "dotColor", "entityId", "entityType", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, 'calendar', $6)"#,
            )
            .bind(&activity.user_id)
            .bind(&activity.text)
            .bind(&activity.bold_parts)
            .bind(&activity.dot_color)
            .bind(&activity.event_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> CalendarStoreError {
    CalendarStoreError::Unavailable(error.to_string())
}
