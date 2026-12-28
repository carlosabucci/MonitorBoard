//! Flow of the listing: read the query string, clamp the page, ask the repository.

use axum::http::StatusCode;
use monitorboard_domain::{
    Actor, TaskFilter, TaskQuery, TaskRepository, TaskScope, TaskStoreError,
};
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::{Page, Paginated};

use super::dto::TaskResponse;
use crate::TASKS_PATH;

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

/// Reads a query parameter that has to be an integer; absent and empty mean "default".
fn integer(raw: Option<&str>, name: &str) -> Result<Option<i64>, ApiError> {
    match raw.map(str::trim) {
        None | Some("") => Ok(None),
        Some(value) => value.parse::<i64>().map(Some).map_err(|_| {
            ApiError::new(
                StatusCode::BAD_REQUEST,
                "Bad Request",
                format!("{name} precisa ser um número inteiro"),
                TASKS_PATH,
            )
        }),
    }
}

/// A repository failure is a `500` with the message the app already shows.
fn store_failure(error: &TaskStoreError) -> ApiError {
    tracing::error!(%error, "leitura de tarefas falhou");

    ApiError::internal(TASKS_PATH)
}
