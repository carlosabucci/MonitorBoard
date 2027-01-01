//! Fila de aprovação no Postgres.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Approval, ApprovalKind, ApprovalQuery, ApprovalRepository, ApprovalStoreError, Decision,
    NewApproval, Requester,
};
use sqlx::FromRow;
use sqlx::postgres::PgPool;
use time::{OffsetDateTime, PrimitiveDateTime};

/// A coluna que guarda o id do registro da feature, por tipo.
///
/// A tabela tem uma coluna por tipo (FK tipada, não JSON genérico); o `COALESCE`
/// devolve a que estiver preenchida, e o CHECK do banco garante que só uma está.
const PEDIDOS: &str = r#"SELECT a."id" AS id, a."kind"::text AS kind,
        COALESCE(a."absenceId", a."expenseId", a."purchaseId") AS subject_id,
        a."requestedById" AS requested_by_id, a."decidedById" AS decided_by_id,
        a."decision"::text AS decision, a."reason" AS reason, a."decidedAt" AS decided_at,
        a."createdAt" AS created_at,
        u."id" AS requester_id, u."name" AS requester_name, u."initials" AS requester_initials
    FROM "Approval" a
    LEFT JOIN "User" u ON u."id" = a."requestedById"
    WHERE ($1::text IS NULL OR a."kind" = $1::text::"ApprovalKind")
      AND ($2::text IS NULL OR a."decision" = $2::text::"ApprovalDecision")
      AND ($3::text IS NULL OR a."requestedById" = $3)
    ORDER BY a."createdAt" DESC
    LIMIT $4"#;

/// Um pedido pelo id, com quem pediu.
const PEDIDO: &str = r#"SELECT a."id" AS id, a."kind"::text AS kind,
        COALESCE(a."absenceId", a."expenseId", a."purchaseId") AS subject_id,
        a."requestedById" AS requested_by_id, a."decidedById" AS decided_by_id,
        a."decision"::text AS decision, a."reason" AS reason, a."decidedAt" AS decided_at,
        a."createdAt" AS created_at,
        u."id" AS requester_id, u."name" AS requester_name, u."initials" AS requester_initials
    FROM "Approval" a
    LEFT JOIN "User" u ON u."id" = a."requestedById"
    WHERE a."id" = $1"#;

/// Linha crua do pedido.
#[derive(Debug, FromRow)]
struct ApprovalRow {
    id: String,
    kind: String,
    subject_id: Option<String>,
    requested_by_id: String,
    decided_by_id: Option<String>,
    decision: String,
    reason: Option<String>,
    decided_at: Option<PrimitiveDateTime>,
    created_at: PrimitiveDateTime,
    requester_id: Option<String>,
    requester_name: Option<String>,
    requester_initials: Option<String>,
}

impl ApprovalRow {
    fn into_approval(self) -> Result<Approval, ApprovalStoreError> {
        let kind = ApprovalKind::from_db(&self.kind).ok_or_else(|| {
            ApprovalStoreError::Unavailable(format!("tipo de pedido desconhecido: {}", self.kind))
        })?;
        let decision = Decision::from_db(&self.decision).ok_or_else(|| {
            ApprovalStoreError::Unavailable(format!("decisão desconhecida: {}", self.decision))
        })?;

        let requester = match (self.requester_id, self.requester_name) {
            (Some(id), Some(name)) => Some(Requester {
                id,
                name,
                initials: self.requester_initials.unwrap_or_default(),
            }),
            _outro => None,
        };

        Ok(Approval {
            id: self.id,
            kind,
            subject_id: self.subject_id.unwrap_or_default(),
            requested_by_id: self.requested_by_id,
            decided_by_id: self.decided_by_id,
            decision,
            reason: self.reason,
            decided_at: self.decided_at.map(PrimitiveDateTime::assume_utc),
            created_at: self.created_at.assume_utc(),
            requester,
        })
    }
}

fn unavailable(erro: &sqlx::Error) -> ApprovalStoreError {
    ApprovalStoreError::Unavailable(erro.to_string())
}

/// Fila de aprovação no Postgres.
#[derive(Clone)]
pub struct ApprovalStore {
    pool: PgPool,
}

impl ApprovalStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Um pedido pelo id, com quem pediu.
    async fn carregar(&self, id: &str) -> Result<Approval, ApprovalStoreError> {
        let linha: Option<ApprovalRow> = sqlx::query_as(PEDIDO)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|erro| unavailable(&erro))?;

        match linha {
            Some(linha) => linha.into_approval(),
            None => Err(ApprovalStoreError::NotFound),
        }
    }
}

impl ApprovalRepository for ApprovalStore {
    fn create(
        &self,
        novo: NewApproval,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Approval, ApprovalStoreError>> + Send + '_>> {
        Box::pin(async move {
            // Um `INSERT` por tipo, e não um montado: `sqlx` recusa SQL dinâmico, e a
            // coluna do registro é a única coisa que muda entre os três.
            let (id,): (String,) = match novo.kind {
                ApprovalKind::Ferias => {
                    sqlx::query_as(
                        r#"INSERT INTO "Approval" ("id", "kind", "absenceId", "requestedById", "createdAt")
                           VALUES (gen_random_uuid()::text, 'ferias', $1, $2, $3)
                           RETURNING "id""#,
                    )
                    .bind(&novo.subject_id)
                    .bind(&novo.requested_by_id)
                    .bind(now)
                    .fetch_one(&self.pool)
                    .await
                    .map_err(|erro| unavailable(&erro))?
                }
                ApprovalKind::Despesa => {
                    sqlx::query_as(
                        r#"INSERT INTO "Approval" ("id", "kind", "expenseId", "requestedById", "createdAt")
                           VALUES (gen_random_uuid()::text, 'despesa', $1, $2, $3)
                           RETURNING "id""#,
                    )
                    .bind(&novo.subject_id)
                    .bind(&novo.requested_by_id)
                    .bind(now)
                    .fetch_one(&self.pool)
                    .await
                    .map_err(|erro| unavailable(&erro))?
                }
                ApprovalKind::Compra => {
                    sqlx::query_as(
                        r#"INSERT INTO "Approval" ("id", "kind", "purchaseId", "requestedById", "createdAt")
                           VALUES (gen_random_uuid()::text, 'compra', $1, $2, $3)
                           RETURNING "id""#,
                    )
                    .bind(&novo.subject_id)
                    .bind(&novo.requested_by_id)
                    .bind(now)
                    .fetch_one(&self.pool)
                    .await
                    .map_err(|erro| unavailable(&erro))?
                }
            };

            self.carregar(&id).await
        })
    }

    fn list(
        &self,
        query: &ApprovalQuery,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Approval>, ApprovalStoreError>> + Send + '_>> {
        let kind = query.kind.map(ApprovalKind::as_str).map(str::to_owned);
        let decision = query.decision.map(Decision::as_str).map(str::to_owned);
        let requested_by = query.requested_by.clone();
        let limit = query.limit;

        Box::pin(async move {
            let linhas: Vec<ApprovalRow> = sqlx::query_as(PEDIDOS)
                .bind(kind.as_deref())
                .bind(decision.as_deref())
                .bind(requested_by.as_deref())
                .bind(limit)
                .fetch_all(&self.pool)
                .await
                .map_err(|erro| unavailable(&erro))?;

            linhas.into_iter().map(ApprovalRow::into_approval).collect()
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Approval, ApprovalStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move { self.carregar(&id).await })
    }

    fn decide(
        &self,
        id: &str,
        decided_by_id: &str,
        decision: Decision,
        reason: Option<String>,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Approval, ApprovalStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let decided_by_id = decided_by_id.to_owned();

        Box::pin(async move {
            let mut tx = self.pool.begin().await.map_err(|erro| unavailable(&erro))?;

            // O `UPDATE` condicional é a trava: quem chega depois não sobrescreve a
            // decisão de quem chegou antes, e o serviço nem precisa checar antes.
            let resultado = sqlx::query(
                r#"UPDATE "Approval"
                   SET "decision" = $2::"ApprovalDecision", "decidedById" = $3, "reason" = $4,
                       "decidedAt" = $5
                   WHERE "id" = $1 AND "decision" = 'pendente'"#,
            )
            .bind(&id)
            .bind(decision.as_str())
            .bind(&decided_by_id)
            .bind(reason.as_deref())
            .bind(now)
            .execute(&mut *tx)
            .await
            .map_err(|erro| unavailable(&erro))?;

            if resultado.rows_affected() == 0 {
                // Ou o pedido não existe, ou já foi decidido: a trilha distingue.
                let existe: Option<(String,)> =
                    sqlx::query_as(r#"SELECT "id" FROM "Approval" WHERE "id" = $1"#)
                        .bind(&id)
                        .fetch_optional(&mut *tx)
                        .await
                        .map_err(|erro| unavailable(&erro))?;

                return if existe.is_some() {
                    Err(ApprovalStoreError::Conflict)
                } else {
                    Err(ApprovalStoreError::NotFound)
                };
            }

            // A decisão entra na trilha na mesma transação: ou as duas ficam, ou nenhuma.
            sqlx::query(
                r#"INSERT INTO "AuditLog"
                       ("id", "userId", "action", "resource", "resourceId", "oldValue", "newValue", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, 'approval_decision', 'Approval', $2,
                           jsonb_build_object('decision', 'pendente'),
                           jsonb_build_object('decision', $3::text, 'reason', $4::text), $5)"#,
            )
            .bind(&decided_by_id)
            .bind(&id)
            .bind(decision.as_str())
            .bind(reason.as_deref())
            .bind(now)
            .execute(&mut *tx)
            .await
            .map_err(|erro| unavailable(&erro))?;

            tx.commit().await.map_err(|erro| unavailable(&erro))?;

            self.carregar(&id).await
        })
    }
}
