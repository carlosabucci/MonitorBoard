//! Férias e ausências no Postgres (#957).

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Absence, AbsenceFilter, AbsenceKind, AbsenceRepository, AbsenceRule, AbsenceStatus,
    AbsenceStoreError, AwayToday, NewAbsence,
};
use sqlx::FromRow;
use sqlx::postgres::PgPool;
use time::{Date, OffsetDateTime, PrimitiveDateTime};

/// As colunas da ausência.
const AUSENCIA: &str = r#"SELECT a."id" AS id, a."userId" AS user_id, a."kind"::text AS kind,
        a."startDate" AS start_date, a."endDate" AS end_date, a."days" AS days,
        a."status"::text AS status, a."note" AS note, a."approvedById" AS approved_by_id,
        a."approvedAt" AS approved_at, a."createdAt" AS created_at,
        a."updatedAt" AS updated_at
    FROM "Absence" a
    WHERE a."id" = $1"#;

/// Linha crua da ausência.
#[derive(Debug, FromRow)]
struct AbsenceRow {
    id: String,
    user_id: String,
    kind: String,
    start_date: Date,
    end_date: Date,
    days: i32,
    status: String,
    note: Option<String>,
    approved_by_id: Option<String>,
    approved_at: Option<PrimitiveDateTime>,
    created_at: PrimitiveDateTime,
    updated_at: PrimitiveDateTime,
}

impl AbsenceRow {
    fn into_ausencia(self) -> Result<Absence, AbsenceStoreError> {
        let kind = AbsenceKind::from_db(&self.kind).ok_or_else(|| {
            AbsenceStoreError::Unavailable(format!("tipo de ausencia desconhecido: {}", self.kind))
        })?;
        let status = AbsenceStatus::from_db(&self.status).ok_or_else(|| {
            AbsenceStoreError::Unavailable(format!("estado desconhecido: {}", self.status))
        })?;

        Ok(Absence {
            id: self.id,
            user_id: self.user_id,
            kind,
            start_date: self.start_date,
            end_date: self.end_date,
            days: self.days,
            status,
            note: self.note,
            approved_by_id: self.approved_by_id,
            approved_at: self.approved_at.map(PrimitiveDateTime::assume_utc),
            created_at: self.created_at.assume_utc(),
            updated_at: self.updated_at.assume_utc(),
        })
    }
}

fn unavailable(erro: &sqlx::Error) -> AbsenceStoreError {
    AbsenceStoreError::Unavailable(erro.to_string())
}

/// Ausências no Postgres.
#[derive(Clone)]
pub struct AbsenceStore {
    pool: PgPool,
}

impl AbsenceStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    async fn carregar(&self, id: &str) -> Result<Absence, AbsenceStoreError> {
        let linha: Option<AbsenceRow> = sqlx::query_as(AUSENCIA)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

        match linha {
            Some(linha) => linha.into_ausencia(),
            None => Err(AbsenceStoreError::NotFound),
        }
    }
}

impl AbsenceRepository for AbsenceStore {
    fn create(
        &self,
        novo: &NewAbsence,
    ) -> Pin<Box<dyn Future<Output = Result<Absence, AbsenceStoreError>> + Send + '_>> {
        let novo = novo.clone();

        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Absence" ("id", "userId", "kind", "startDate", "endDate", "days",
                       "status", "note", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2::"AbsenceKind", $3, $4, $5,
                       'solicitado', $6, $7, $7)
                   RETURNING "id""#,
            )
            .bind(&novo.user_id)
            .bind(novo.kind.as_str())
            .bind(novo.start_date)
            .bind(novo.end_date)
            .bind(novo.days)
            .bind(&novo.note)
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
    ) -> Pin<Box<dyn Future<Output = Result<Option<Absence>, AbsenceStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<AbsenceRow> = sqlx::query_as(AUSENCIA)
                .bind(&id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linha.map(AbsenceRow::into_ausencia).transpose()
        })
    }

    fn list(
        &self,
        filtro: &AbsenceFilter,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Absence>, AbsenceStoreError>> + Send + '_>> {
        let filtro = filtro.clone();

        Box::pin(async move {
            // O recorte de período é de sobreposição: o pedido que começa antes e termina
            // depois da janela também está dentro dela.
            let linhas: Vec<AbsenceRow> = sqlx::query_as(
                r#"SELECT a."id" AS id, a."userId" AS user_id, a."kind"::text AS kind,
                       a."startDate" AS start_date, a."endDate" AS end_date, a."days" AS days,
                       a."status"::text AS status, a."note" AS note,
                       a."approvedById" AS approved_by_id, a."approvedAt" AS approved_at,
                       a."createdAt" AS created_at, a."updatedAt" AS updated_at
                   FROM "Absence" a
                   WHERE ($1::text IS NULL OR a."status" = $1::text::"AbsenceStatus")
                     AND ($2::date IS NULL OR a."endDate" >= $2)
                     AND ($3::date IS NULL OR a."startDate" <= $3)
                     AND ($4::text IS NULL OR a."userId" = $4)
                   ORDER BY a."startDate" DESC, a."createdAt" DESC"#,
            )
            .bind(filtro.status.map(AbsenceStatus::as_str))
            .bind(filtro.from)
            .bind(filtro.to)
            .bind(&filtro.user_id)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            linhas.into_iter().map(AbsenceRow::into_ausencia).collect()
        })
    }

    fn decide(
        &self,
        id: &str,
        status: AbsenceStatus,
        approved_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Absence, AbsenceStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let approved_by = approved_by.to_owned();

        Box::pin(async move {
            // A decisão só vale sobre pedido ainda pendente: um `UPDATE` condicional evita
            // que dois cliques mudem a mesma decisão duas vezes.
            let alteradas = sqlx::query(
                r#"UPDATE "Absence"
                   SET "status" = $2::"AbsenceStatus", "approvedById" = $3, "approvedAt" = $4,
                       "updatedAt" = $4
                   WHERE "id" = $1 AND "status" = 'solicitado'"#,
            )
            .bind(&id)
            .bind(status.as_str())
            .bind(&approved_by)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?
            .rows_affected();

            if alteradas == 0 {
                return Err(AbsenceStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn cancel(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Absence, AbsenceStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let user_id = user_id.to_owned();

        Box::pin(async move {
            // Só o próprio pedido, e só enquanto pendente: cancelar o que já foi decidido
            // apagaria a decisão de outra pessoa.
            let alteradas = sqlx::query(
                r#"UPDATE "Absence" SET "status" = 'cancelado', "updatedAt" = $3
                   WHERE "id" = $1 AND "userId" = $2 AND "status" = 'solicitado'"#,
            )
            .bind(&id)
            .bind(&user_id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?
            .rows_affected();

            if alteradas == 0 {
                return Err(AbsenceStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn approved_for(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Absence>, AbsenceStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<AbsenceRow> = sqlx::query_as(
                r#"SELECT a."id" AS id, a."userId" AS user_id, a."kind"::text AS kind,
                       a."startDate" AS start_date, a."endDate" AS end_date, a."days" AS days,
                       a."status"::text AS status, a."note" AS note,
                       a."approvedById" AS approved_by_id, a."approvedAt" AS approved_at,
                       a."createdAt" AS created_at, a."updatedAt" AS updated_at
                   FROM "Absence" a
                   WHERE a."userId" = $1 AND a."status" = 'aprovado'
                   ORDER BY a."startDate" ASC"#,
            )
            .bind(&user_id)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            linhas.into_iter().map(AbsenceRow::into_ausencia).collect()
        })
    }

    fn pending_days(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i32, AbsenceStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let (dias,): (i64,) = sqlx::query_as(
                r#"SELECT COALESCE(SUM("days"), 0) FROM "Absence"
                   WHERE "userId" = $1 AND "status" = 'solicitado'"#,
            )
            .bind(&user_id)
            .fetch_one(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(i32::try_from(dias).unwrap_or(i32::MAX))
        })
    }

    fn away_on(
        &self,
        dia: Date,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<AwayToday>, AbsenceStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<(String, String, Date, String)> = sqlx::query_as(
                r#"SELECT a."userId", u."name", a."endDate", a."kind"::text
                   FROM "Absence" a
                   JOIN "User" u ON u."id" = a."userId"
                   WHERE a."status" = 'aprovado'
                     AND a."startDate" <= $1
                     AND a."endDate" >= $1
                   ORDER BY u."name" ASC"#,
            )
            .bind(dia)
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            linhas
                .into_iter()
                .map(|(user_id, name, back_on, kind)| {
                    let kind = AbsenceKind::from_db(&kind).ok_or_else(|| {
                        AbsenceStoreError::Unavailable(format!("tipo desconhecido: {kind}"))
                    })?;

                    Ok(AwayToday {
                        user_id,
                        name,
                        // A volta é o dia seguinte ao último dia fora.
                        back_on: back_on.next_day().unwrap_or(back_on),
                        kind: Some(kind),
                    })
                })
                .collect()
        })
    }

    fn rules(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<AbsenceRule>, AbsenceStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<(String, i32, i32, i32, i32, PrimitiveDateTime)> = sqlx::query_as(
                r#"SELECT "kind"::text, "entitlementDays", "accrualMonths", "minNoticeDays",
                       "maxPendingDays", "updatedAt"
                   FROM "AbsenceRule"
                   ORDER BY "kind" ASC"#,
            )
            .fetch_all(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            linhas
                .into_iter()
                .map(
                    |(kind, entitlement_days, accrual_months, min_notice_days, max_pending, at)| {
                        let kind = AbsenceKind::from_db(&kind).ok_or_else(|| {
                            AbsenceStoreError::Unavailable(format!("tipo desconhecido: {kind}"))
                        })?;

                        Ok(AbsenceRule {
                            kind,
                            entitlement_days,
                            accrual_months,
                            min_notice_days,
                            max_pending_days: max_pending,
                            updated_at: at.assume_utc(),
                        })
                    },
                )
                .collect()
        })
    }

    fn save_rule(
        &self,
        rule: &AbsenceRule,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<AbsenceRule, AbsenceStoreError>> + Send + '_>> {
        let rule = *rule;

        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "AbsenceRule" ("kind", "entitlementDays", "accrualMonths",
                       "minNoticeDays", "maxPendingDays", "updatedAt")
                   VALUES ($1::"AbsenceKind", $2, $3, $4, $5, $6)
                   ON CONFLICT ("kind") DO UPDATE
                   SET "entitlementDays" = EXCLUDED."entitlementDays",
                       "accrualMonths" = EXCLUDED."accrualMonths",
                       "minNoticeDays" = EXCLUDED."minNoticeDays",
                       "maxPendingDays" = EXCLUDED."maxPendingDays",
                       "updatedAt" = EXCLUDED."updatedAt""#,
            )
            .bind(rule.kind.as_str())
            .bind(rule.entitlement_days)
            .bind(rule.accrual_months)
            .bind(rule.min_notice_days)
            .bind(rule.max_pending_days)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

            Ok(AbsenceRule {
                updated_at: now,
                ..rule
            })
        })
    }
}
