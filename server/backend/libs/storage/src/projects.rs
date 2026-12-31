//! Projetos sobre o Postgres: uma consulta por lista, com membros e contagem.
//!
//! Os membros vêm de um `json_agg` correlacionado e a contagem de um subselect, os
//! dois na mesma consulta do projeto: nada de buscar membros por projeto depois. A
//! criação grava o projeto, os membros e a atividade numa transação só.

use std::future::Future;
use std::pin::Pin;

use monitorboard_domain::{
    NewProject, Project, ProjectChange, ProjectMember, ProjectRepository, ProjectStatus,
    ProjectStoreError,
};
use serde_json::Value;
use sqlx::{FromRow, PgPool};
use time::{OffsetDateTime, PrimitiveDateTime};

/// A lista, do mais recente para o mais antigo.
const LISTAR_TODOS: &str = r#"SELECT
        p."id"          AS id,
        p."name"        AS name,
        p."description" AS description,
        p."progress"    AS progress,
        p."color"       AS color,
        p."status"::text AS status,
        p."statusLabel" AS status_label,
        p."deadline"    AS deadline,
        p."startDate"   AS start_date,
        p."createdAt"   AS created_at,
        p."updatedAt"   AS updated_at,
        COALESCE((
            SELECT json_agg(json_build_object(
                       'role', m."role",
                       'user', json_build_object(
                           'id', u."id",
                           'name', u."name",
                           'initials', u."initials",
                           'avatarGradient', u."avatarGradient"
                       )
                   ) ORDER BY m."joinedAt")
            FROM "ProjectMember" m
            JOIN "User" u ON u."id" = m."userId"
            WHERE m."projectId" = p."id"
        ), '[]'::json) AS members,
        (SELECT count(*) FROM "Task" t WHERE t."projectId" = p."id") AS task_count,
        (SELECT count(*) FROM "Task" t WHERE t."projectId" = p."id"
            AND t."status" = 'done'::"TaskStatus") AS tasks_done,
        (SELECT count(*) FROM "Task" t WHERE t."projectId" = p."id"
            AND t."status" = 'review'::"TaskStatus") AS tasks_review
    FROM "Project" p
    WHERE p."deletedAt" IS NULL
    ORDER BY p."updatedAt" DESC"#;

/// Um projeto pelo id.
const BUSCAR: &str = r#"SELECT
        p."id"          AS id,
        p."name"        AS name,
        p."description" AS description,
        p."progress"    AS progress,
        p."color"       AS color,
        p."status"::text AS status,
        p."statusLabel" AS status_label,
        p."deadline"    AS deadline,
        p."startDate"   AS start_date,
        p."createdAt"   AS created_at,
        p."updatedAt"   AS updated_at,
        COALESCE((
            SELECT json_agg(json_build_object(
                       'role', m."role",
                       'user', json_build_object(
                           'id', u."id",
                           'name', u."name",
                           'initials', u."initials",
                           'avatarGradient', u."avatarGradient"
                       )
                   ) ORDER BY m."joinedAt")
            FROM "ProjectMember" m
            JOIN "User" u ON u."id" = m."userId"
            WHERE m."projectId" = p."id"
        ), '[]'::json) AS members,
        (SELECT count(*) FROM "Task" t WHERE t."projectId" = p."id") AS task_count,
        (SELECT count(*) FROM "Task" t WHERE t."projectId" = p."id"
            AND t."status" = 'done'::"TaskStatus") AS tasks_done,
        (SELECT count(*) FROM "Task" t WHERE t."projectId" = p."id"
            AND t."status" = 'review'::"TaskStatus") AS tasks_review
    FROM "Project" p
    WHERE p."id" = $1 AND p."deletedAt" IS NULL"#;

/// Linha crua do projeto.
#[derive(Debug, FromRow)]
struct ProjectRow {
    id: String,
    name: String,
    description: Option<String>,
    progress: i32,
    color: String,
    status: String,
    status_label: String,
    deadline: Option<PrimitiveDateTime>,
    start_date: Option<PrimitiveDateTime>,
    created_at: Option<PrimitiveDateTime>,
    updated_at: Option<PrimitiveDateTime>,
    members: Value,
    task_count: i64,
    tasks_done: i64,
    tasks_review: i64,
}

impl ProjectRow {
    fn into_project(self) -> Result<Project, ProjectStoreError> {
        let status = ProjectStatus::from_db(&self.status).ok_or_else(|| {
            ProjectStoreError::Unavailable(format!("estado desconhecido: {}", self.status))
        })?;

        let members: Vec<ProjectMember> =
            serde_json::from_value(self.members).map_err(|error| {
                ProjectStoreError::Unavailable(format!("membros invalidos: {error}"))
            })?;

        Ok(Project {
            id: self.id,
            name: self.name,
            description: self.description,
            progress: self.progress,
            color: self.color,
            status,
            status_label: self.status_label,
            deadline: self.deadline.map(PrimitiveDateTime::assume_utc),
            start_date: self.start_date.map(PrimitiveDateTime::assume_utc),
            created_at: self.created_at.map(PrimitiveDateTime::assume_utc),
            updated_at: self.updated_at.map(PrimitiveDateTime::assume_utc),
            members,
            task_count: self.task_count,
            tasks_done: self.tasks_done,
            tasks_review: self.tasks_review,
        })
    }
}

/// Projetos no Postgres.
#[derive(Clone)]
pub struct ProjectStore {
    pool: PgPool,
}

impl ProjectStore {
    /// Aponta o adapter para o pool do processo.
    #[must_use]
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Um projeto pelo id, com o `SELECT` de [`BUSCAR`].
    async fn carregar(&self, id: &str) -> Result<Project, ProjectStoreError> {
        let linha: Option<ProjectRow> = sqlx::query_as(BUSCAR)
            .bind(id)
            .fetch_optional(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

        match linha {
            Some(linha) => linha.into_project(),
            None => Err(ProjectStoreError::NotFound),
        }
    }
}

impl ProjectRepository for ProjectStore {
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Project>, ProjectStoreError>> + Send + '_>> {
        Box::pin(async move {
            let linhas: Vec<ProjectRow> = sqlx::query_as(LISTAR_TODOS)
                .fetch_all(&self.pool)
                .await
                .map_err(|error| unavailable(&error))?;

            linhas
                .into_iter()
                .map(ProjectRow::into_project)
                .collect::<Result<Vec<_>, _>>()
        })
    }

    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Project>, ProjectStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            match self.carregar(&id).await {
                Ok(projeto) => Ok(Some(projeto)),
                Err(ProjectStoreError::NotFound) => Ok(None),
                Err(outro) => Err(outro),
            }
        })
    }

    fn create(
        &self,
        novo: NewProject,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Project, ProjectStoreError>> + Send + '_>> {
        Box::pin(async move {
            let mut transacao = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            let (id,): (String,) = sqlx::query_as(
                r#"INSERT INTO "Project"
                       ("id", "name", "description", "color", "deadline", "startDate", "createdAt", "updatedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, $4, $5, $5, $5)
                   RETURNING "id""#,
            )
            .bind(&novo.name)
            .bind(novo.description.as_deref())
            .bind(&novo.color)
            .bind(novo.deadline)
            .bind(now)
            .fetch_one(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            sqlx::query(
                r#"INSERT INTO "ProjectMember" ("id", "projectId", "userId", "role", "joinedAt")
                   VALUES (gen_random_uuid()::text, $1, $2, 'owner', $3)"#,
            )
            .bind(&id)
            .bind(&novo.creator_id)
            .bind(now)
            .execute(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            for membro in novo.member_ids.iter().filter(|id| **id != novo.creator_id) {
                sqlx::query(
                    r#"INSERT INTO "ProjectMember" ("id", "projectId", "userId", "role", "joinedAt")
                       VALUES (gen_random_uuid()::text, $1, $2, 'member', $3)
                       ON CONFLICT ("projectId", "userId") DO NOTHING"#,
                )
                .bind(&id)
                .bind(membro)
                .bind(now)
                .execute(&mut *transacao)
                .await
                .map_err(|error| unavailable(&error))?;
            }

            sqlx::query(
                r#"INSERT INTO "Activity" ("id", "userId", "text", "boldParts", "dotColor", "entityId", "entityType", "createdAt")
                   VALUES (gen_random_uuid()::text, $1, $2, $3, 'var(--purple)', $4, 'project', $5)"#,
            )
            .bind(&novo.creator_id)
            .bind(format!("criou o projeto {{{}}}", novo.name))
            .bind(vec![novo.name.clone()])
            .bind(&id)
            .bind(now)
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

    fn update(
        &self,
        id: &str,
        change: ProjectChange,
    ) -> Pin<Box<dyn Future<Output = Result<Project, ProjectStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            let resultado = sqlx::query(
                r#"UPDATE "Project"
                   SET "name"        = COALESCE($2, "name"),
                       "description" = COALESCE($3, "description"),
                       "color"       = COALESCE($4, "color"),
                       "deadline"    = COALESCE($5, "deadline"),
                       "progress"    = COALESCE($6, "progress"),
                       "status"      = COALESCE($7::"ProjectStatus", "status"),
                       "statusLabel" = COALESCE($8, "statusLabel"),
                       "updatedAt"   = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(change.name)
            .bind(change.description)
            .bind(change.color)
            .bind(change.deadline)
            .bind(change.progress)
            .bind(change.status.map(ProjectStatus::as_str))
            .bind(change.status_label)
            .execute(&self.pool)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(ProjectStoreError::NotFound);
            }

            self.carregar(&id).await
        })
    }

    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), ProjectStoreError>> + Send + '_>> {
        let id = id.to_owned();

        Box::pin(async move {
            // #460, opção 1: a tarefa nunca é apagada junto, só desvinculada, e isso
            // acontece na mesma transação do soft delete — senão ela fica apontando
            // para um projeto que nenhuma tela mostra.
            let mut transacao = self
                .pool
                .begin()
                .await
                .map_err(|error| unavailable(&error))?;

            let resultado = sqlx::query(
                r#"UPDATE "Project"
                   SET "deletedAt" = $2,
                       "updatedAt" = now()
                   WHERE "id" = $1 AND "deletedAt" IS NULL"#,
            )
            .bind(&id)
            .bind(now)
            .execute(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            if resultado.rows_affected() == 0 {
                return Err(ProjectStoreError::NotFound);
            }

            // Quantas tarefas vão perder o projeto: o número vai no feed de atividade,
            // para o desvínculo não ser invisível para quem abre a tarefa depois.
            let desvinculadas: i64 =
                sqlx::query_scalar(r#"SELECT count(*) FROM "Task" WHERE "projectId" = $1"#)
                    .bind(&id)
                    .fetch_one(&mut *transacao)
                    .await
                    .map_err(|error| unavailable(&error))?;

            sqlx::query(
                r#"UPDATE "Task"
                   SET "projectId" = NULL,
                       "updatedAt" = now()
                   WHERE "projectId" = $1"#,
            )
            .bind(&id)
            .execute(&mut *transacao)
            .await
            .map_err(|error| unavailable(&error))?;

            if desvinculadas > 0 {
                let plural = if desvinculadas == 1 {
                    "tarefa"
                } else {
                    "tarefas"
                };

                sqlx::query(
                    r#"INSERT INTO "Activity" ("id", "userId", "text", "boldParts", "dotColor", "entityId", "entityType", "createdAt")
                       VALUES (gen_random_uuid()::text, NULL, $1, ARRAY[]::text[], 'var(--orange)', $2, 'project', $3)"#,
                )
                .bind(format!(
                    "desvinculou {desvinculadas} {plural} do projeto removido"
                ))
                .bind(&id)
                .bind(now)
                .execute(&mut *transacao)
                .await
                .map_err(|error| unavailable(&error))?;
            }

            transacao
                .commit()
                .await
                .map_err(|error| unavailable(&error))?;

            Ok(())
        })
    }
}

/// Falha do banco virando erro do domínio.
fn unavailable(error: &sqlx::Error) -> ProjectStoreError {
    ProjectStoreError::Unavailable(error.to_string())
}
