//! Pessoas sobre o Postgres: `SELECT` explícito por coluna, nunca `*`.
//!
//! A listagem não carrega `passwordHash` porque a struct de linha não tem o campo:
//! o que não é pedido ao banco não tem como aparecer na resposta. As ações
//! administrativas gravam auditoria na mesma chamada que muda a linha.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    PeopleAudit, PeoplePage, PeopleQuery, PeopleRepository, PeopleStoreError, Person, PersonChange,
    RoleName,
};
use serde_json::Value;
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// Uma página, com o total do filtro na mesma consulta.
const LISTAR: &str = r#"SELECT
        u."id"             AS id,
        u."name"           AS name,
        u."email"          AS email,
        u."initials"       AS initials,
        u."dept"           AS dept,
        u."roleName"::text AS role,
        u."status"::text   AS status,
        u."avatarGradient" AS avatar_gradient,
        u."avatarUrl"      AS avatar_url,
        u."accountStatus"::text AS account_status,
        u."createdAt"      AS created_at,
        u."lastLoginAt"    AS last_login_at,
        u."twoFactorEnabled" AS two_factor_enabled,
        count(*) OVER ()   AS total
    FROM "User" u
    WHERE u."deletedAt" IS NULL
      AND ($1::text IS NULL
           OR u."name"  ILIKE '%' || $1 || '%'
           OR u."email" ILIKE '%' || $1 || '%'
           OR u."dept"  ILIKE '%' || $1 || '%')
    ORDER BY u."name" ASC
    LIMIT $2 OFFSET $3"#;

/// A fila de aprovação: cargo `pending`, conta ativa, não removida.
const PENDENTES: &str = r#"SELECT
        u."id"             AS id,
        u."name"           AS name,
        u."email"          AS email,
        u."initials"       AS initials,
        u."dept"           AS dept,
        u."roleName"::text AS role,
        u."status"::text   AS status,
        u."avatarGradient" AS avatar_gradient,
        u."avatarUrl"      AS avatar_url,
        u."accountStatus"::text AS account_status,
        u."createdAt"      AS created_at,
        u."lastLoginAt"    AS last_login_at,
        u."twoFactorEnabled" AS two_factor_enabled
    FROM "User" u
    WHERE u."roleName" = 'pending'
      AND u."accountStatus" = 'active'
      AND u."deletedAt" IS NULL
    ORDER BY u."createdAt" ASC"#;

/// Uma pessoa pelo id, sem as removidas.
const BUSCAR: &str = r#"SELECT
        u."id"             AS id,
        u."name"           AS name,
        u."email"          AS email,
        u."initials"       AS initials,
        u."dept"           AS dept,
        u."roleName"::text AS role,
        u."status"::text   AS status,
        u."avatarGradient" AS avatar_gradient,
        u."avatarUrl"      AS avatar_url,
        u."accountStatus"::text AS account_status,
        u."createdAt"      AS created_at,
        u."lastLoginAt"    AS last_login_at,
        u."twoFactorEnabled" AS two_factor_enabled
    FROM "User" u
    WHERE u."id" = $1 AND u."deletedAt" IS NULL"#;

/// Linha crua da pessoa.
#[derive(Debug, FromRow)]
struct PersonRow {
    id: String,
    name: String,
    email: String,
    initials: String,
    dept: String,
    role: String,
    status: String,
    avatar_gradient: String,
    avatar_url: Option<String>,
    account_status: String,
    created_at: Option<PrimitiveDateTime>,
    last_login_at: Option<PrimitiveDateTime>,
    two_factor_enabled: bool,
}

/// Linha da listagem, com o total da janela.
#[derive(Debug, FromRow)]
struct PageRow {
    #[sqlx(flatten)]
    person: PersonRow,
    total: i64,
}

impl PersonRow {
    fn into_person(self) -> Result<Person, PeopleStoreError> {
        let role = RoleName::from_db(&self.role).ok_or_else(|| {
            PeopleStoreError::Unavailable(format!("cargo desconhecido no banco: {}", self.role))
        })?;

        Ok(Person {
            id: self.id,
            name: self.name,
            email: self.email,
            initials: self.initials,
            dept: self.dept,
            role,
            status: self.status,
            avatar_gradient: self.avatar_gradient,
            avatar_url: self.avatar_url,
            account_status: self.account_status,
            created_at: self.created_at.map(PrimitiveDateTime::assume_utc),
            last_login_at: self.last_login_at.map(PrimitiveDateTime::assume_utc),
            two_factor_enabled: self.two_factor_enabled,
        })
    }
}

/// Pessoas no Postgres.
#[derive(Clone)]
pub struct PeopleStore {
    pool: PgPool,
}

impl PeopleStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Uma pessoa pelo id, com o `SELECT` explícito de [`BUSCAR`].
    async fn carregar(&self, id: &str) -> Result<Person, PeopleStoreError> {
        let linha: Option<PersonRow> = sqlx::query_as(BUSCAR)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => linha.into_person(),
            None => Err(PeopleStoreError::NotFound),
        }
    }
}

impl PeopleRepository for PeopleStore {
    fn list(
        &self,
        query: PeopleQuery,
    ) -> Pin<Box<dyn Future<Output = Result<PeoplePage, PeopleStoreError>> + Send + '_>> {
        Box::pin(async move {
            let busca = query.search.as_deref().filter(|termo| !termo.is_empty());
            let offset = (query.page - 1) * query.limit;

            let linhas: Vec<PageRow> = sqlx::query_as(LISTAR)
                .bind(busca)
                .bind(query.limit)
                .bind(offset)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            let total = linhas.first().map_or(0, |linha| linha.total);
            let mut people = Vec::with_capacity(linhas.len());

            for linha in linhas {
                people.push(linha.person.into_person()?);
            }

            Ok(PeoplePage { people, total })
        })
    }

    fn pending(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Person>, PeopleStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<PersonRow> = sqlx::query_as(PENDENTES)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            linhas
                .into_iter()
                .map(PersonRow::into_person)
                .collect::<Result<Vec<_>, _>>()
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Person>, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            match self.carregar(&id).await {
                Ok(person) => Ok(Some(person)),
                Err(PeopleStoreError::NotFound) => Ok(None),
                Err(outro) => Err(outro),
            }
        })
    }

    fn update(
        &self,
        id: &str,
        change: PersonChange,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let avatar_url_limpa = matches!(change.avatar_url, Some(None));
            let avatar_url = change.avatar_url.flatten();

            let resultado = sqlx::query(
                r#"UPDATE "User"
                   SET "name"           = COALESCE($2, "name"),
                       "dept"           = COALESCE($3, "dept"),
                       "avatarGradient" = COALESCE($4, "avatarGradient"),
                       "avatarUrl"      = CASE WHEN $5 THEN NULL ELSE COALESCE($6, "avatarUrl") END,
                       "initials"       = COALESCE($7, "initials"),
                       "updatedAt"      = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(change.name)
            .bind(change.dept)
            .bind(change.avatar_gradient)
            .bind(avatar_url_limpa)
            .bind(avatar_url)
            .bind(change.initials)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(PeopleStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn assign_role(
        &self,
        id: &str,
        role: RoleName,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();
        let role = role.as_str().to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "User"
                   SET "roleName" = $2::"RoleName",
                       "updatedAt" = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(role)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(PeopleStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn suspend(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "User"
                   SET "accountStatus" = 'suspended',
                       "refreshToken" = NULL,
                       "refreshTokenExp" = NULL,
                       "updatedAt" = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(PeopleStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn restore(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "User"
                   SET "accountStatus" = 'active',
                       "updatedAt" = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(PeopleStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "User"
                   SET "deletedAt" = $2,
                       "accountStatus" = 'deleted',
                       "refreshToken" = NULL,
                       "refreshTokenExp" = NULL,
                       "updatedAt" = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(now)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(PeopleStoreError::NotFound);
            }

            Ok(())
        })
    }

    fn other_active_owners(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i64, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let (quantos,): (i64,) = sqlx::query_as(
                r#"SELECT count(*) FROM "User"
                   WHERE "roleName" = 'owner'
                     AND "accountStatus" = 'active'
                     AND "deletedAt" IS NULL
                     AND "id" <> $1"#,
            )
            .bind(id)
            .fetch_one(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(quantos)
        })
    }

    fn preferences(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Value>, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<(Option<Value>,)> = sqlx::query_as(
                r#"SELECT "preferences" FROM "User" WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linha.map(|(preferencias,)| {
                preferencias.unwrap_or_else(|| Value::Object(serde_json::Map::new()))
            }))
        })
    }

    fn set_preferences(
        &self,
        id: &str,
        preferences: Value,
    ) -> Pin<Box<dyn Future<Output = Result<Value, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let linha: Option<(Option<Value>,)> = sqlx::query_as(
                r#"UPDATE "User"
                   SET "preferences" = $2,
                       "updatedAt" = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL
                   RETURNING "preferences""#,
            )
            .bind(id)
            .bind(preferences)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            match linha {
                Some((preferencias,)) => Ok(preferencias.unwrap_or(Value::Null)),
                None => Err(PeopleStoreError::NotFound),
            }
        })
    }

    fn merge_preferences(
        &self,
        id: &str,
        patch: Value,
        max_bytes: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Value>, PeopleStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            // Merge no banco, numa instrução só: dois `PATCH` simultâneos do mesmo usuário
            // não se perdem como aconteceria com leitura seguida de escrita. O teto de
            // bytes é medido aqui, com `octet_length` do jsonb, e não no app: é a mesma
            // medida que o Nest usa, então os dois recusam exatamente o mesmo corpo.
            let linha: Option<(Option<Value>,)> = sqlx::query_as(
                r#"UPDATE "User"
                   SET "preferences" = COALESCE("preferences", '{}'::jsonb) || $2::jsonb,
                       "updatedAt" = now()
                   WHERE "id" = $1
                     AND "deletedAt" IS NULL
                     AND octet_length((COALESCE("preferences", '{}'::jsonb) || $2::jsonb)::text) <= $3
                   RETURNING "preferences""#,
            )
            .bind(id)
            .bind(patch)
            .bind(max_bytes)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(linha.map(|(preferencias,)| {
                preferencias.unwrap_or_else(|| Value::Object(serde_json::Map::new()))
            }))
        })
    }

    fn audit(
        &self,
        entry: PeopleAudit,
    ) -> Pin<Box<dyn Future<Output = Result<(), PeopleStoreError>> + Send + '_>> {
        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "AuditLog"
                       ("id", "userId", "action", "resource", "resourceId", "ipAddress", "oldValue", "newValue", "metadata")
                   VALUES (gen_random_uuid()::text, $1, $2::"AuditAction", 'users', $3, $4, $5, $6, $7)"#,
            )
            .bind(entry.actor_id)
            .bind(entry.action)
            .bind(entry.target_id)
            .bind(entry.ip)
            .bind(entry.old_value)
            .bind(entry.new_value)
            .bind(entry.metadata)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }

    fn notify(
        &self,
        user_id: &str,
        title: &str,
        body: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), PeopleStoreError>> + Send + '_>> {
        let user_id = user_id.to_owned();
        let title = title.to_owned();
        let body = body.to_owned();

        Box::pin(async move {
            sqlx::query(
                r#"INSERT INTO "Notification" ("id", "userId", "title", "body", "type", "icon", "iconBg", "iconColor")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, 'system', 'shield', 'var(--blue-tint)', 'var(--blue)')"#,
            )
            .bind(user_id)
            .bind(title)
            .bind(body)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> PeopleStoreError {
    PeopleStoreError::Unavailable(error.to_string())
}
