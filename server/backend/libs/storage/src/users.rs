//! Contas sobre o Postgres: a leitura do login e a escrita da sessão.
//!
//! O SQL é constante do código; o que vem do cliente entra como parâmetro. Os
//! nomes de tabela e coluna são os que o Prisma criou e o Nest usa hoje, então a
//! mesma linha serve às duas APIs durante a migração.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{Account, AccountStatus, RoleName, User, UserRepository, UserStoreError};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Colunas da conta, com os nomes que o `FromRow` espera.
const SELECT_ACCOUNT: &str = r#"SELECT
        u."id"                AS id,
        u."email"             AS email,
        u."name"              AS name,
        u."initials"          AS initials,
        u."roleName"::text    AS role_name,
        u."accountStatus"::text AS account_status,
        u."deletedAt"         AS deleted_at,
        u."passwordHash"      AS password_hash,
        u."refreshToken"      AS refresh_token,
        u."refreshTokenExp"   AS refresh_token_exp,
        u."failedLoginCount"  AS failed_login_count
    FROM "User" u"#;

/// Linha crua da conta.
#[derive(Debug, FromRow)]
struct AccountRow {
    id: String,
    email: String,
    name: String,
    initials: String,
    role_name: String,
    account_status: String,
    deleted_at: Option<PrimitiveDateTime>,
    password_hash: String,
    refresh_token: Option<String>,
    refresh_token_exp: Option<PrimitiveDateTime>,
    failed_login_count: i32,
}

impl AccountRow {
    fn into_account(self) -> Result<Account, UserStoreError> {
        let role = RoleName::from_db(&self.role_name).ok_or_else(|| UserStoreError::Corrupt {
            column: "roleName",
            value: self.role_name.clone(),
        })?;
        let account_status = AccountStatus::from_db(&self.account_status).ok_or_else(|| {
            UserStoreError::Corrupt {
                column: "accountStatus",
                value: self.account_status.clone(),
            }
        })?;

        Ok(Account {
            user: User {
                id: self.id,
                email: self.email,
                name: self.name,
                initials: self.initials,
                role,
                account_status,
                deleted_at: self.deleted_at.map(primitive_to_offset),
            },
            password_hash: self.password_hash,
            refresh_token: self.refresh_token,
            refresh_token_exp: self.refresh_token_exp.map(primitive_to_offset),
            failed_login_count: self.failed_login_count,
        })
    }
}

/// O `PrimitiveDateTime` do `sqlx` é UTC neste banco: o Prisma grava `timestamp(3)`.
fn primitive_to_offset(value: PrimitiveDateTime) -> OffsetDateTime {
    value.assume_utc()
}

/// Adapter das contas.
#[derive(Clone)]
pub struct UserStore {
    pool: PgPool,
}

impl UserStore {
    /// Envolve o pool que o processo já abriu.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn unavailable(error: &sqlx::Error) -> UserStoreError {
    UserStoreError::Unavailable(error.to_string())
}

impl UserRepository for UserStore {
    fn find_by_email(
        &self,
        email: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Account>, UserStoreError>> + Send + '_>> {
        let email = email.to_owned();

        Box::pin(async move {
            let sql = format!("{SELECT_ACCOUNT} WHERE u.\"email\" = $1");
            let row = sqlx::query_as::<_, AccountRow>(sqlx::AssertSqlSafe(sql))
                .bind(email)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            row.map(AccountRow::into_account).transpose()
        })
    }

    fn find_by_id(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Account>, UserStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let sql = format!("{SELECT_ACCOUNT} WHERE u.\"id\" = $1");
            let row = sqlx::query_as::<_, AccountRow>(sqlx::AssertSqlSafe(sql))
                .bind(id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            row.map(AccountRow::into_account).transpose()
        })
    }

    fn store_refresh_token(
        &self,
        user_id: &str,
        token: &str,
        expires_at: Option<OffsetDateTime>,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let token = token.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "refreshToken" = $2, "refreshTokenExp" = $3, "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .bind(token)
            .bind(expires_at)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn clear_refresh_token(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "refreshToken" = NULL, "refreshTokenExp" = NULL, "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn count_active_owners(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<i64, UserStoreError>> + Send + '_>> {
        Box::pin(async move {
            let total: i64 = sqlx::query_scalar(
                r#"SELECT count(*) FROM "User"
                   WHERE "roleName" = 'owner' AND "accountStatus" = 'active' AND "deletedAt" IS NULL"#,
            )
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(total)
        })
    }

    fn delete_own_account(
        &self,
        user_id: &str,
        now: OffsetDateTime,
        ip: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let ip = ip.map(str::to_owned);

        Box::pin(async move {
            let mut transaction = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            sqlx::query(
                r#"UPDATE "User"
                   SET "deletedAt" = $2,
                       "accountStatus" = 'deleted',
                       "refreshToken" = NULL,
                       "refreshTokenExp" = NULL,
                       "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(&user_id)
            .bind(now)
            .execute(&mut *transaction)
            .await
            .map_err(|error| unavailable(&error))?;

            sqlx::query(
                r#"INSERT INTO "AuditLog" ("id", "userId", "action", "resource", "resourceId", "ipAddress")
                   VALUES (gen_random_uuid()::text, $1, 'user_delete', 'users', $1, $2)"#,
            )
            .bind(&user_id)
            .bind(ip)
            .execute(&mut *transaction)
            .await
            .map_err(|error| unavailable(&error))?;

            transaction
                .commit()
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}
