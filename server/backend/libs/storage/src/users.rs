//! Contas sobre o Postgres: a leitura do login e a escrita da sessão.
//!
//! O SQL é constante do código; o que vem do cliente entra como parâmetro. Os
//! nomes de tabela e coluna são os que o Prisma criou e o Nest usa hoje, então a
//! mesma linha serve às duas APIs durante a migração.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, CurrentSession, DeviceSession, Invite, LoginHistoryEntry,
    NewUser, PasswordResetRepository, RoleName, SessionRepository, SessionsFuture, User,
    UserProfile, UserRepository, UserStoreError,
};
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Linha crua do convite.
#[derive(Debug, FromRow)]
struct InviteRow {
    code: String,
    #[sqlx(rename = "expiresAt")]
    expires_at: Option<PrimitiveDateTime>,
    #[sqlx(rename = "usedAt")]
    used_at: Option<PrimitiveDateTime>,
    #[sqlx(rename = "revokedAt")]
    revoked_at: Option<PrimitiveDateTime>,
}

impl InviteRow {
    fn into_invite(self) -> Invite {
        Invite {
            code: self.code,
            expires_at: self.expires_at.map(PrimitiveDateTime::assume_utc),
            used_at: self.used_at.map(PrimitiveDateTime::assume_utc),
            revoked_at: self.revoked_at.map(PrimitiveDateTime::assume_utc),
        }
    }
}

/// Colunas da conta, com os nomes que o `FromRow` espera.
const SELECT_ACCOUNT: &str = r#"SELECT
        u."id"                AS id,
        u."email"             AS email,
        u."name"              AS name,
        u."initials"          AS initials,
        u."dept"              AS dept,
        u."avatarGradient"    AS avatar_gradient,
        u."avatarUrl"         AS avatar_url,
        u."roleName"::text    AS role_name,
        u."accountStatus"::text AS account_status,
        u."deletedAt"         AS deleted_at,
        u."passwordHash"      AS password_hash,
        u."refreshToken"      AS refresh_token,
        u."refreshTokenExp"   AS refresh_token_exp,
        u."failedLoginCount"  AS failed_login_count,
        u."failedLoginResetAt" AS failed_login_reset_at,
        u."twoFactorEnabled"  AS two_factor_enabled,
        u."twoFactorSecret"   AS two_factor_secret,
        u."lastLoginIp"       AS last_login_ip
    FROM "User" u"#;

/// Linha crua da conta.
#[derive(Debug, FromRow)]
struct AccountRow {
    id: String,
    email: String,
    name: String,
    initials: String,
    dept: String,
    avatar_gradient: String,
    avatar_url: Option<String>,
    role_name: String,
    account_status: String,
    deleted_at: Option<PrimitiveDateTime>,
    password_hash: String,
    refresh_token: Option<String>,
    refresh_token_exp: Option<PrimitiveDateTime>,
    failed_login_count: i32,
    failed_login_reset_at: Option<PrimitiveDateTime>,
    two_factor_enabled: bool,
    two_factor_secret: Option<String>,
    last_login_ip: Option<String>,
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
                dept: self.dept,
                avatar_gradient: self.avatar_gradient,
                avatar_url: self.avatar_url,
                role,
                account_status,
                deleted_at: self.deleted_at.map(primitive_to_offset),
            },
            password_hash: self.password_hash,
            refresh_token: self.refresh_token,
            refresh_token_exp: self.refresh_token_exp.map(primitive_to_offset),
            failed_login_count: self.failed_login_count,
            failed_login_reset_at: self.failed_login_reset_at.map(primitive_to_offset),
            two_factor_enabled: self.two_factor_enabled,
            two_factor_secret: self.two_factor_secret,
            last_login_ip: self.last_login_ip,
        })
    }
}

/// O `PrimitiveDateTime` do `sqlx` é UTC neste banco: o Prisma grava `timestamp(3)`.
fn primitive_to_offset(value: PrimitiveDateTime) -> OffsetDateTime {
    value.assume_utc()
}

/// Colunas do perfil de `GET /auth/me`.
const SELECT_PROFILE: &str = r#"SELECT
        u."id"               AS id,
        u."email"            AS email,
        u."name"             AS name,
        u."initials"         AS initials,
        u."dept"             AS dept,
        u."roleName"::text   AS role_name,
        u."status"::text     AS status,
        u."avatarGradient"   AS avatar_gradient,
        u."avatarUrl"        AS avatar_url,
        u."twoFactorEnabled" AS two_factor_enabled,
        u."emailVerified"    AS email_verified,
        u."lastLoginAt"      AS last_login_at,
        u."createdAt"        AS created_at
    FROM "User" u WHERE u."id" = $1"#;

/// Linha crua do perfil.
#[derive(Debug, FromRow)]
struct ProfileRow {
    id: String,
    email: String,
    name: String,
    initials: String,
    dept: String,
    role_name: String,
    status: String,
    avatar_gradient: String,
    avatar_url: Option<String>,
    two_factor_enabled: bool,
    email_verified: bool,
    last_login_at: Option<PrimitiveDateTime>,
    created_at: Option<PrimitiveDateTime>,
}

impl ProfileRow {
    fn into_profile(self) -> Result<UserProfile, UserStoreError> {
        let role = RoleName::from_db(&self.role_name).ok_or(UserStoreError::Corrupt {
            column: "roleName",
            value: self.role_name.clone(),
        })?;

        Ok(UserProfile {
            id: self.id,
            email: self.email,
            name: self.name,
            initials: self.initials,
            dept: self.dept,
            role,
            status: self.status,
            avatar_gradient: self.avatar_gradient,
            avatar_url: self.avatar_url,
            two_factor_enabled: self.two_factor_enabled,
            email_verified: self.email_verified,
            last_login_at: self.last_login_at.map(primitive_to_offset),
            created_at: self.created_at.map(primitive_to_offset),
        })
    }
}

/// Sessão aberta: o que `GET /auth/sessions` lê da conta.
const SELECT_SESSION: &str = r#"SELECT
        u."lastLoginIp"      AS last_login_ip,
        u."lastLoginAt"      AS last_login_at,
        u."refreshTokenExp"  AS refresh_token_exp
    FROM "User" u WHERE u."id" = $1"#;

/// Histórico de logins: as 20 últimas linhas de auditoria da conta.
const SELECT_LOGIN_HISTORY: &str = r#"SELECT
        a."id"         AS id,
        a."ipAddress"  AS ip_address,
        a."userAgent"  AS user_agent,
        a."createdAt"  AS created_at,
        a."metadata"   AS metadata
    FROM "AuditLog" a
    WHERE a."userId" = $1 AND a."action" = 'login'
    ORDER BY a."createdAt" DESC
    LIMIT 20"#;

/// Linha da sessão aberta.
#[derive(Debug, FromRow)]
struct SessionRow {
    last_login_ip: Option<String>,
    last_login_at: Option<PrimitiveDateTime>,
    refresh_token_exp: Option<PrimitiveDateTime>,
}

/// Linha do histórico de logins.
#[derive(Debug, FromRow)]
struct LoginRow {
    id: String,
    ip_address: Option<String>,
    user_agent: Option<String>,
    created_at: Option<PrimitiveDateTime>,
    metadata: Option<serde_json::Value>,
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

    /// Segredos TOTP ainda em texto claro, para a migração manual cifrar.
    ///
    /// # Errors
    ///
    /// Returns [`UserStoreError`] when the database does not answer.
    pub async fn segredos_em_texto_claro(&self) -> Result<Vec<(String, String)>, UserStoreError> {
        let linhas: Vec<(String, String)> = sqlx::query_as(
            r#"SELECT "id", "twoFactorSecret" FROM "User"
               WHERE "twoFactorSecret" IS NOT NULL
                 AND "twoFactorSecret" NOT LIKE 'enc:v1:%'
               ORDER BY "id""#,
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

        Ok(linhas)
    }

    /// Grava o segredo TOTP já cifrado, sem mexer no resto da conta.
    ///
    /// # Errors
    ///
    /// Returns [`UserStoreError`] when the database does not answer.
    pub async fn gravar_segredo_cifrado(
        &self,
        user_id: &str,
        valor: &str,
    ) -> Result<(), UserStoreError> {
        sqlx::query(r#"UPDATE "User" SET "twoFactorSecret" = $2 WHERE "id" = $1"#)
            .bind(user_id)
            .bind(valor)
            .execute(&self.pool)
            .await
            .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

        Ok(())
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

    fn set_two_factor(
        &self,
        user_id: &str,
        secret: Option<&str>,
        enabled: bool,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let secret = secret.map(str::to_owned);

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "twoFactorSecret" = $2, "twoFactorEnabled" = $3, "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .bind(secret)
            .bind(enabled)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn find_sessions(&self, user_id: &str) -> SessionsFuture<'_> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let sessao = sqlx::query_as::<_, SessionRow>(sqlx::AssertSqlSafe(SELECT_SESSION))
                .bind(&user_id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            let Some(sessao) = sessao else {
                return Ok(None);
            };

            let agora = OffsetDateTime::now_utc();
            let expires_at = sessao.refresh_token_exp.map(primitive_to_offset);

            let historico =
                sqlx::query_as::<_, LoginRow>(sqlx::AssertSqlSafe(SELECT_LOGIN_HISTORY))
                    .bind(&user_id)
                    .fetch_all(&self.pool)
                    .await
                    .map_err(|error| unavailable(&error))?
                    .into_iter()
                    .map(|linha| LoginHistoryEntry {
                        id: linha.id,
                        ip_address: linha.ip_address,
                        user_agent: linha.user_agent,
                        created_at: linha.created_at.map(primitive_to_offset),
                        failed: linha
                            .metadata
                            .as_ref()
                            .and_then(|metadata| metadata.get("failed"))
                            .and_then(serde_json::Value::as_bool)
                            .unwrap_or(false),
                    })
                    .collect();

            Ok(Some((
                CurrentSession {
                    ip_address: sessao.last_login_ip,
                    last_seen_at: sessao.last_login_at.map(primitive_to_offset),
                    expires_at,
                    is_active: expires_at.is_some_and(|expira| agora < expira),
                },
                historico,
            )))
        })
    }

    fn find_profile(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<UserProfile>, UserStoreError>> + Send + '_>>
    {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let row =
                sqlx::query_as::<_, ProfileRow>(sqlx::AssertSqlSafe(SELECT_PROFILE.to_owned()))
                    .bind(user_id)
                    .fetch_optional(&self.pool)
                    .await
                    .map_err(|error| unavailable(&error))?;

            row.map(ProfileRow::into_profile).transpose()
        })
    }

    fn set_password(
        &self,
        user_id: &str,
        password_hash: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let password_hash = password_hash.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "passwordHash" = $2,
                       "refreshToken" = NULL,
                       "refreshTokenExp" = NULL,
                       "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .bind(password_hash)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn record_login(
        &self,
        user_id: &str,
        refresh_hash: &str,
        refresh_expires_at: OffsetDateTime,
        ip: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<Option<String>, UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let refresh_hash = refresh_hash.to_owned();
        let ip = ip.map(str::to_owned);

        Box::pin(async move {
            // A leitura do IP antigo e a gravação do novo vão na mesma transação, com a
            // linha travada: dois logins simultâneos do mesmo IP novo recebem o valor
            // antigo uma vez só, e o aviso de acesso novo sai uma vez.
            let mut transacao = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            let anterior: Option<Option<String>> = sqlx::query_scalar(
                r#"SELECT "lastLoginIp" FROM "User" WHERE "id" = $1 FOR UPDATE"#,
            )
            .bind(&user_id)
            .fetch_optional(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            sqlx::query(
                r#"UPDATE "User"
                   SET "refreshToken" = $2,
                       "refreshTokenExp" = $3,
                       "lastLoginAt" = now(),
                       "lastLoginIp" = $4,
                       "status" = 'online',
                       "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(&user_id)
            .bind(refresh_hash)
            .bind(refresh_expires_at)
            .bind(ip)
            .execute(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            transacao
                .commit()
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(anterior.flatten())
        })
    }

    fn record_failed_login(
        &self,
        user_id: &str,
        now: OffsetDateTime,
        ip: Option<&str>,
        lockout_minutes: i64,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let ip = ip.map(str::to_owned);

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "failedLoginCount" = "failedLoginCount" + 1,
                       "failedLoginResetAt" = $2 + make_interval(mins => $4::int),
                       "lastFailedLoginAt" = $2,
                       "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .bind(now)
            .bind(ip)
            .bind(lockout_minutes)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn reset_failed_attempts(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "failedLoginCount" = 0,
                       "failedLoginResetAt" = NULL,
                       "lastFailedLoginAt" = NULL,
                       "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn end_session(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "refreshToken" = NULL,
                       "refreshTokenExp" = NULL,
                       "status" = 'offline',
                       "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn audit(
        &self,
        entry: AuditEntry,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "AuditLog" ("id", "userId", "action", "resource", "resourceId", "ipAddress", "metadata")
                   VALUES (gen_random_uuid()::text, $1, $2::"AuditAction", $3, $4, $5, $6)"#,
            )
            .bind(entry.user_id)
            .bind(entry.action)
            .bind(entry.resource)
            .bind(entry.resource_id)
            .bind(entry.ip)
            .bind(entry.metadata)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn find_invite(
        &self,
        code: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Invite>, UserStoreError>> + Send + '_>> {
        let code = code.to_owned();

        Box::pin(async move {
            let row: Option<InviteRow> = sqlx::query_as(
                r#"SELECT "code", "expiresAt", "usedAt", "revokedAt"
                       FROM "InviteCode"
                       WHERE "code" = $1"#,
            )
            .bind(code)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(row.map(InviteRow::into_invite))
        })
    }

    fn consume_invite(
        &self,
        code: &str,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let code = code.to_owned();
        let user_id = user_id.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "InviteCode"
                   SET "usedAt" = now(),
                       "usedById" = $2
                   WHERE "code" = $1"#,
            )
            .bind(code)
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn create_user(
        &self,
        draft: NewUser,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "User" (
                       "id", "name", "initials", "avatarGradient", "email", "passwordHash",
                       "roleName", "accountStatus", "emailVerified"
                   )
                   VALUES ($1, $2, $3, $4, $5, $6, 'pending', 'active', true)"#,
            )
            .bind(draft.id)
            .bind(draft.name)
            .bind(draft.initials)
            .bind(draft.avatar_gradient)
            .bind(draft.email)
            .bind(draft.password_hash)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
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

impl PasswordResetRepository for UserStore {
    fn start(
        &self,
        user_id: &str,
        token: &str,
        expires_at: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let token = token.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "passwordResetToken" = $2,
                       "passwordResetExp" = $3,
                       "updatedAt" = now()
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

    fn find_by_token(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Account>, UserStoreError>> + Send + '_>> {
        let token = token.to_owned();

        Box::pin(async move {
            let sql = format!(
                "{SELECT_ACCOUNT} WHERE u.\"passwordResetToken\" = $1 AND u.\"passwordResetExp\" > $2"
            );
            let row = sqlx::query_as::<_, AccountRow>(sqlx::AssertSqlSafe(sql))
                .bind(token)
                .bind(now)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            row.map(AccountRow::into_account).transpose()
        })
    }

    fn reset_password(
        &self,
        user_id: &str,
        password_hash: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let password_hash = password_hash.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"UPDATE "User"
                   SET "passwordHash" = $2,
                       "refreshToken" = NULL,
                       "refreshTokenExp" = NULL,
                       "passwordResetToken" = NULL,
                       "passwordResetExp" = NULL,
                       "updatedAt" = now()
                   WHERE "id" = $1"#,
            )
            .bind(user_id)
            .bind(password_hash)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}

impl SessionRepository for UserStore {
    fn open(
        &self,
        user_id: &str,
        sessao: &DeviceSession,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let sessao = sessao.clone();

        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "Session"
                     ("id", "userId", "refreshTokenHash", "expiresAt", "ip", "userAgent")
                   VALUES ($1, $2, $3, $4, $5, $6)"#,
            )
            .bind(&sessao.id)
            .bind(user_id)
            .bind(&sessao.refresh_token_hash)
            .bind(offset_to_primitive(sessao.expires_at))
            .bind(sessao.ip)
            .bind(sessao.user_agent)
            .execute(&self.pool)
            .await
            .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

            Ok(())
        })
    }

    fn find(
        &self,
        session_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<DeviceSession>, UserStoreError>> + Send + '_>>
    {
        let session_id = session_id.to_owned();

        Box::pin(async move {
            let linha: Option<SessionDeviceRow> = sqlx::query_as(
                r#"SELECT "id",
                          "refreshTokenHash" AS refresh_token_hash,
                          "expiresAt"        AS expires_at,
                          "ip",
                          "userAgent"        AS user_agent,
                          "lastUsedAt"       AS last_used_at
                   FROM "Session" WHERE "id" = $1"#,
            )
            .bind(session_id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

            Ok(linha.map(SessionDeviceRow::into_session))
        })
    }

    fn touch(
        &self,
        session_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let session_id = session_id.to_owned();

        Box::pin(async move {
            sqlx::query(r#"UPDATE "Session" SET "lastUsedAt" = $2 WHERE "id" = $1"#)
                .bind(session_id)
                .bind(offset_to_primitive(now))
                .execute(&self.pool)
                .await
                .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

            Ok(())
        })
    }

    fn close(
        &self,
        session_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let session_id = session_id.to_owned();

        Box::pin(async move {
            sqlx::query(r#"DELETE FROM "Session" WHERE "id" = $1"#)
                .bind(session_id)
                .execute(&self.pool)
                .await
                .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

            Ok(())
        })
    }

    fn close_others(
        &self,
        user_id: &str,
        keep: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let keep = keep.to_owned();

        Box::pin(async move {
            sqlx::query(r#"DELETE FROM "Session" WHERE "userId" = $1 AND "id" <> $2"#)
                .bind(user_id)
                .bind(keep)
                .execute(&self.pool)
                .await
                .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

            Ok(())
        })
    }

    fn list(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<DeviceSession>, UserStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();

        Box::pin(async move {
            let linhas: Vec<SessionDeviceRow> = sqlx::query_as(
                r#"SELECT "id",
                          "refreshTokenHash" AS refresh_token_hash,
                          "expiresAt"        AS expires_at,
                          "ip",
                          "userAgent"        AS user_agent,
                          "lastUsedAt"       AS last_used_at
                   FROM "Session"
                   WHERE "userId" = $1 AND "expiresAt" > CURRENT_TIMESTAMP
                   ORDER BY "lastUsedAt" DESC NULLS LAST, "createdAt" DESC"#,
            )
            .bind(user_id)
            .fetch_all(&self.pool)
            .await
            .map_err(|error| UserStoreError::Unavailable(error.to_string()))?;

            Ok(linhas
                .into_iter()
                .map(SessionDeviceRow::into_session)
                .collect())
        })
    }
}

/// Linha da tabela `Session`, como o `sqlx` devolve.
#[derive(Debug, sqlx::FromRow)]
struct SessionDeviceRow {
    id: String,
    refresh_token_hash: String,
    expires_at: PrimitiveDateTime,
    ip: Option<String>,
    user_agent: Option<String>,
    last_used_at: Option<PrimitiveDateTime>,
}

impl SessionDeviceRow {
    fn into_session(self) -> DeviceSession {
        DeviceSession {
            id: self.id,
            refresh_token_hash: self.refresh_token_hash,
            expires_at: primitive_to_offset(self.expires_at),
            ip: self.ip,
            user_agent: self.user_agent,
            last_used_at: self.last_used_at.map(primitive_to_offset),
        }
    }
}

/// O caminho de volta: `OffsetDateTime` para a coluna `timestamp(3)` do banco.
fn offset_to_primitive(valor: OffsetDateTime) -> PrimitiveDateTime {
    PrimitiveDateTime::new(valor.date(), valor.time())
}
