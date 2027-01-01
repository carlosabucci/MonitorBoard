//! Flows of the task routes: listing, creation, update and removal.

use axum::http::StatusCode;
use monitorboard_domain::{
    Actor, TaskActivity, TaskFilter, TaskInputError, TaskQuery, TaskRepository, TaskScope,
    TaskStoreError, TaskUpdate, uuid_like,
};
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::{Page, Paginated};
use serde_json::Value;
use time::OffsetDateTime;

use super::dto::{RemovedResponse, TaskChartResponse, TaskResponse};
use super::validation;

/// Answers `GET /api/v1/tasks` with the page the actor can see.
///
/// # Errors
///
/// Returns `400` for a `page` or `limit` that is not an integer, and `500` when
/// the repository fails.
pub async fn list(
    repository: &dyn TaskRepository,
    actor: &Actor,
    request: super::dto::ListRequest,
) -> Result<Paginated<TaskResponse>, ApiError> {
    let page = Page::new(
        integer(request.page.as_deref(), "page")?,
        integer(request.limit.as_deref(), "limit")?,
    );
    let filter = TaskFilter::parse(request.filter.as_deref());
    let query = TaskQuery {
        scope: TaskScope::for_actor(actor),
        filter,
        limit: page.limit,
        offset: page.offset,
    };

    let found = repository
        .list(query)
        .await
        .map_err(|error| store_failure(&error))?;
    let tasks = found.tasks.iter().map(TaskResponse::from).collect();

    Ok(Paginated::new(tasks, page, found.total))
}

/// Quantos dias o gráfico cobre quando a query não diz.
const CHART_DAYS_DEFAULT: i64 = 7;

/// Teto do gráfico: acima disso o Nest corta, em vez de recusar.
const CHART_DAYS_MAX: i64 = 30;

/// Answers `GET /api/v1/tasks/chart` with the daily series the actor can see.
///
/// # Errors
///
/// Returns `400` for a `days` that is not an integer or is below 1, and `500` when
/// the repository fails.
pub async fn chart(
    repository: &dyn TaskRepository,
    actor: &Actor,
    days: Option<&str>,
) -> Result<Vec<TaskChartResponse>, ApiError> {
    // O Nest faz `Math.min(inteiro(days, 'days', 7, 1), 30)`: texto inválido e zero
    // são erro do cliente, e acima do teto ele corta em silêncio.
    let days = match integer(days, "days")? {
        None => CHART_DAYS_DEFAULT,
        Some(valor) if valor < 1 => {
            return Err(ApiError::new(
                StatusCode::BAD_REQUEST,
                "days precisa ser no mínimo 1",
            ));
        }
        Some(valor) => valor.min(CHART_DAYS_MAX),
    };

    let linhas = repository
        .chart(
            TaskScope::for_actor(actor),
            i32::try_from(days).unwrap_or(i32::try_from(CHART_DAYS_MAX).unwrap_or(30)),
        )
        .await
        .map_err(|error| store_failure(&error))?;

    Ok(linhas.into_iter().map(TaskChartResponse::from).collect())
}

/// Reads a query parameter that has to be an integer; absent and empty mean "default".
fn integer(raw: Option<&str>, name: &str) -> Result<Option<i64>, ApiError> {
    match raw.map(str::trim) {
        None | Some("") => Ok(None),
        Some(value) => value.parse::<i64>().map(Some).map_err(|_| {
            ApiError::new(
                StatusCode::BAD_REQUEST,
                format!("{name} precisa ser um número inteiro"),
            )
        }),
    }
}

/// A repository failure is a `500` with the message the app already shows.
fn store_failure(error: &TaskStoreError) -> ApiError {
    tracing::error!(%error, "leitura de tarefas falhou");

    ApiError::internal()
}

/// Answers `POST /api/v1/tasks`.
///
/// # Errors
///
/// Returns `500` for a body the schema refuses (the same status the `NestJS` API
/// answers today, see `docs/contract-divergences.md`) and when the repository fails.
pub async fn create(
    repository: &dyn TaskRepository,
    actor: &Actor,
    body: &Value,
) -> Result<TaskResponse, ApiError> {
    let draft = validation::draft(body).map_err(|error| input_failure(&error))?;
    let now = OffsetDateTime::now_utc();
    let id = uuid::Uuid::now_v7().to_string();

    let task = repository
        .create(id, draft, actor.id.clone(), now)
        .await
        .map_err(|error| store_failure(&error))?;

    // A atividade é registro acessório: se ela falhar, a tarefa criada continua valendo.
    let activity = TaskActivity::created(
        uuid::Uuid::now_v7().to_string(),
        &actor.id,
        &task.creator.name,
        &task.title,
    );
    if let Err(error) = repository.log_activity(activity).await {
        tracing::warn!(%error, "atividade da tarefa nao foi gravada");
    }

    Ok(TaskResponse::from(&task))
}

/// Answers `PATCH /api/v1/tasks/:id`.
///
/// # Errors
///
/// Returns `400` for an id that is not a UUID, `404` when the task does not exist,
/// `403` when the actor cannot edit it, `500` for a body the schema refuses, and
/// `500` when the repository fails.
pub async fn update(
    repository: &dyn TaskRepository,
    actor: &Actor,
    id: &str,
    body: &Value,
) -> Result<TaskResponse, ApiError> {
    let id = identifier(id)?;
    let current = find(repository, &id).await?;

    if !current.can_edit(actor) {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "Sem permissão para editar esta tarefa",
        ));
    }

    let changes = validation::changes(body).map_err(|error| input_failure(&error))?;
    let now = OffsetDateTime::now_utc();
    let update = TaskUpdate::resolve(changes, now);

    let updated = repository
        .update(id, update, now)
        .await
        .map_err(|error| store_failure(&error))?
        .ok_or_else(not_found)?;

    Ok(TaskResponse::from(&updated))
}

/// Answers `DELETE /api/v1/tasks/:id`.
///
/// # Errors
///
/// Returns `400` for an id that is not a UUID, `404` when the task does not exist,
/// `403` when the actor cannot remove it, and `500` when the repository fails.
pub async fn remove(
    repository: &dyn TaskRepository,
    actor: &Actor,
    id: &str,
) -> Result<RemovedResponse, ApiError> {
    let id = identifier(id)?;
    let current = find(repository, &id).await?;

    if !current.can_delete(actor) {
        return Err(ApiError::new(StatusCode::FORBIDDEN, "Sem permissão"));
    }

    let removed = repository
        .soft_delete(id, OffsetDateTime::now_utc())
        .await
        .map_err(|error| store_failure(&error))?;
    if !removed {
        return Err(not_found());
    }

    Ok(RemovedResponse::new())
}

/// Id da rota: o `ParseUUIDPipe` do Nest recusa o que não é UUID com `400`.
fn identifier(raw: &str) -> Result<String, ApiError> {
    if uuid_like(raw) {
        Ok(raw.to_owned())
    } else {
        Err(ApiError::new(
            StatusCode::BAD_REQUEST,
            "Validation failed (uuid is expected)",
        ))
    }
}

/// Tarefa pelo id, ou o `404` do contrato.
async fn find(
    repository: &dyn TaskRepository,
    id: &str,
) -> Result<monitorboard_domain::Task, ApiError> {
    repository
        .find(id)
        .await
        .map_err(|error| store_failure(&error))?
        .ok_or_else(not_found)
}

/// `404` da tarefa que não existe.
fn not_found() -> ApiError {
    ApiError::new(StatusCode::NOT_FOUND, "Tarefa não encontrada")
}

/// Corpo que o schema recusa: `400` com o campo e o motivo, como o Nest responde
/// depois de traduzir o `ZodError` do serviço em `400` (`docs/contract-divergences.md`,
/// itens 1 e 7). Erro do cliente não é erro do servidor.
fn input_failure(error: &TaskInputError) -> ApiError {
    tracing::debug!(%error, "corpo de tarefa recusado");

    ApiError::new(StatusCode::BAD_REQUEST, error.to_string())
}
