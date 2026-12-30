//! Finanças sobre o Postgres: os lançamentos, o filtro paginado e a folha.
//!
//! O valor sai do `numeric(15,2)` como `float8` (`::float8`), que é a mesma conversão
//! que o Prisma faz para `Number`: assim a soma do Rust é bit a bit a do Nest. O
//! filtro da lista monta o `WHERE` com bind em cada pedaço, nunca com texto colado.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    FinanceRepository, FinanceStoreError, FinanceTransaction, NewTransaction, PaymentStatus,
    PayrollUser, TransactionChange, TransactionPage, TransactionQuery, TransactionType,
};
use sqlx::{FromRow, PgPool, Postgres, QueryBuilder};
use time::{OffsetDateTime, PrimitiveDateTime};

/// O estado do pagamento como o Postgres o guarda: o enum `PaymentStatus`.
///
/// Precisa do tipo declarado: um `&str` não é aceito num parâmetro que o banco
/// tipa como enum (`column "status" is of type "PaymentStatus" but expression is
/// of type text`), e o cast `::text::"PaymentStatus"` no SQL não resolve.
#[derive(Debug, Clone, Copy, sqlx::Type)]
#[sqlx(type_name = "PaymentStatus", rename_all = "lowercase")]
enum StatusPg {
    Paid,
    Pending,
}

impl From<PaymentStatus> for StatusPg {
    fn from(estado: PaymentStatus) -> Self {
        match estado {
            PaymentStatus::Paid => Self::Paid,
            PaymentStatus::Pending => Self::Pending,
        }
    }
}

/// As colunas do lançamento.
///
/// É macro para caber no `concat!`: o `query_as` do sqlx 0.9 só aceita SQL literal.
macro_rules! colunas {
    () => {
        r#"t."id"          AS id,
        t."description" AS description,
        t."amount"::float8 AS amount,
        t."type"::text  AS transaction_type,
        t."category"    AS category,
        t."tag"         AS tag,
        t."tagColor"    AS tag_color,
        t."status"::text AS status,
        t."date"        AS date,
        t."createdById" AS created_by_id,
        t."createdAt"   AS created_at"#
    };
}

/// Todos os lançamentos, do mais recente para o mais antigo.
const LISTAR: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "FinanceTransaction" t
    ORDER BY t."date" DESC"#
);

/// Um lançamento pelo id.
const BUSCAR: &str = concat!(
    r#"SELECT "#,
    colunas!(),
    r#"
    FROM "FinanceTransaction" t
    WHERE t."id" = $1"#
);

/// Linha crua do lançamento.
#[derive(Debug, FromRow)]
struct TransactionRow {
    id: String,
    description: String,
    amount: f64,
    transaction_type: String,
    category: String,
    tag: String,
    tag_color: String,
    status: Option<String>,
    date: PrimitiveDateTime,
    created_by_id: Option<String>,
    created_at: PrimitiveDateTime,
}

impl TransactionRow {
    fn into_transaction(self) -> Result<FinanceTransaction, FinanceStoreError> {
        let transaction_type =
            TransactionType::from_db(&self.transaction_type).ok_or_else(|| {
                FinanceStoreError::Unavailable(format!(
                    "tipo desconhecido: {}",
                    self.transaction_type
                ))
            })?;

        Ok(FinanceTransaction {
            id: self.id,
            description: self.description,
            amount: self.amount,
            transaction_type,
            category: self.category,
            tag: self.tag,
            tag_color: self.tag_color,
            status: self.status.as_deref().and_then(PaymentStatus::from_db),
            date: self.date.assume_utc(),
            created_by_id: self.created_by_id,
            created_at: self.created_at.assume_utc(),
        })
    }
}

/// A conta que entra na folha.
#[derive(Debug, FromRow)]
struct PayrollRow {
    id: String,
    name: String,
    initials: String,
    dept: String,
    role: String,
    avatar_gradient: String,
    created_at: PrimitiveDateTime,
}

/// Finanças no Postgres.
#[derive(Clone)]
pub struct FinanceStore {
    pool: PgPool,
}

impl FinanceStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Um lançamento pelo id.
    async fn carregar(&self, id: &str) -> Result<FinanceTransaction, FinanceStoreError> {
        let linha: Option<TransactionRow> = sqlx::query_as(BUSCAR)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => linha.into_transaction(),
            None => Err(FinanceStoreError::NotFound),
        }
    }

    /// O `WHERE` do filtro, montado com bind em cada pedaço.
    fn filtro(query: &TransactionQuery, builder: &mut QueryBuilder<Postgres>) {
        builder.push(" WHERE 1 = 1");

        if let Some(tipo) = query.transaction_type {
            builder.push(" AND t.\"type\" = ");
            builder.push_bind(tipo.as_str().to_owned());
            builder.push("::\"TransactionType\"");
        }

        if let Some(categoria) = &query.category {
            builder.push(" AND t.\"category\" ILIKE ");
            builder.push_bind(format!("%{categoria}%"));
        }

        if let Some(busca) = &query.search {
            builder.push(" AND t.\"description\" ILIKE ");
            builder.push_bind(format!("%{busca}%"));
        }

        if let Some(de) = query.from {
            builder.push(" AND t.\"date\" >= ");
            builder.push_bind(de);
        }

        if let Some(ate) = query.to {
            builder.push(" AND t.\"date\" <= ");
            builder.push_bind(ate);
        }
    }
}

impl FinanceRepository for FinanceStore {
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<FinanceTransaction>, FinanceStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<TransactionRow> = sqlx::query_as(LISTAR)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            linhas
                .into_iter()
                .map(TransactionRow::into_transaction)
                .collect::<Result<Vec<_>, _>>()
        })
    }

    fn page(
        &self,
        query: TransactionQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TransactionPage, FinanceStoreError>> + Send + '_>> {
        Box::pin(async move {
            let mut contagem: QueryBuilder<Postgres> =
                QueryBuilder::new(r#"SELECT count(*) FROM "FinanceTransaction" t"#);
            Self::filtro(&query, &mut contagem);

            let (total,): (i64,) = contagem
                .build_query_as()
                .fetch_one(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            let mut lista: QueryBuilder<Postgres> = QueryBuilder::new(concat!(
                r#"SELECT "#,
                colunas!(),
                r#" FROM "FinanceTransaction" t"#
            ));
            Self::filtro(&query, &mut lista);
            lista.push(" ORDER BY t.\"date\" DESC, t.\"id\" DESC LIMIT ");
            lista.push_bind(query.limit);
            lista.push(" OFFSET ");
            lista.push_bind((query.page - 1) * query.limit);

            let linhas: Vec<TransactionRow> = lista
                .build_query_as()
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            let rows = linhas
                .into_iter()
                .map(TransactionRow::into_transaction)
                .collect::<Result<Vec<_>, _>>()?;

            Ok(TransactionPage { rows, total })
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<
        Box<dyn Future<Output = Result<Option<FinanceTransaction>, FinanceStoreError>> + Send + '_>,
    > {
        let id = id.to_owned();

        Box::pin(async move {
            match self.carregar(&id).await {
                Ok(lancamento) => Ok(Some(lancamento)),
                Err(FinanceStoreError::NotFound) => Ok(None),
                Err(outro) => Err(outro),
            }
        })
    }

    fn create(
        &self,
        novo: NewTransaction,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<FinanceTransaction, FinanceStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "FinanceTransaction"
                       ("id", "description", "amount", "type", "category", "tag", "tagColor",
                        "status", "date", "createdById", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2::numeric, $3::"TransactionType", $4, $5, $6, $7, $8, $9, $10, $10)
                   RETURNING "id""#,
            )
            .bind(&novo.description)
            .bind(novo.amount)
            .bind(novo.transaction_type.as_str())
            .bind(&novo.category)
            .bind(&novo.tag)
            .bind(&novo.tag_color)
            .bind(novo.status.map(StatusPg::from))
            .bind(novo.date)
            .bind(&novo.created_by_id)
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
        change: TransactionChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<FinanceTransaction, FinanceStoreError>> + Send + '_>>
    {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "FinanceTransaction"
                   SET "description" = COALESCE($2, "description"),
                       "amount"      = COALESCE($3::numeric, "amount"),
                       "type"        = COALESCE($4::"TransactionType", "type"),
                       "category"    = COALESCE($5, "category"),
                       "tag"         = COALESCE($6, "tag"),
                       "tagColor"    = COALESCE($7, "tagColor"),
                       "status"      = COALESCE($8, "status"),
                       "date"        = COALESCE($9, "date"),
                       "updatedAt"   = $10
                   WHERE "id" = $1"#,
            )
            .bind(&id)
            .bind(change.description)
            .bind(change.amount)
            .bind(change.transaction_type.map(TransactionType::as_str))
            .bind(change.category)
            .bind(change.tag)
            .bind(change.tag_color)
            .bind(change.status.map(StatusPg::from))
            .bind(change.date)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(FinanceStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), FinanceStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(r#"DELETE FROM "FinanceTransaction" WHERE "id" = $1"#)
                .bind(&id)
                .execute(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(FinanceStoreError::NotFound);
            }

            Ok(())
        })
    }

    fn categories(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<String>, FinanceStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<(String,)> = sqlx::query_as(
                r#"SELECT DISTINCT "category" FROM "FinanceTransaction" ORDER BY "category" ASC"#,
            )
            .fetch_all(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linhas.into_iter().map(|(categoria,)| categoria).collect())
        })
    }

    fn payroll_users(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PayrollUser>, FinanceStoreError>> + Send + '_>>
    {
        Box::pin(async move {
            let linhas: Vec<PayrollRow> = sqlx::query_as(
                r#"SELECT "id", "name", "initials", "dept", "roleName"::text AS role,
                          "avatarGradient" AS avatar_gradient, "createdAt" AS created_at
                   FROM "User"
                   WHERE "accountStatus" = 'active'
                   ORDER BY "id" ASC"#,
            )
            .fetch_all(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linhas
                .into_iter()
                .map(|linha| PayrollUser {
                    id: linha.id,
                    name: linha.name,
                    initials: linha.initials,
                    dept: linha.dept,
                    role: linha.role,
                    avatar_gradient: linha.avatar_gradient,
                    created_at: linha.created_at.assume_utc(),
                })
                .collect())
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> FinanceStoreError {
    FinanceStoreError::Unavailable(error.to_string())
}
