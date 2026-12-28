//! Flow of the stats route: the same scope as the listing, in one query.

use monitorboard_domain::{Actor, TaskRepository, TaskScope, TaskStoreError};
use monitorboard_http::error::ApiError;

use super::dto::TaskStatsResponse;
use crate::STATS_PATH;

/// Answers `GET /api/v1/tasks/stats` with the numbers the actor can see.
///
/// # Errors
///
/// Returns `500` when the repository fails.
pub async fn stats(
    repository: &dyn TaskRepository,
    actor: &Actor,
) -> Result<TaskStatsResponse, ApiError> {
    let stats = repository
        .stats(TaskScope::for_actor(actor))
        .await
        .map_err(|error| store_failure(&error))?;

    Ok(TaskStatsResponse::from(stats))
}

/// A repository failure is a `500` with the message the app already shows.
fn store_failure(error: &TaskStoreError) -> ApiError {
    tracing::error!(%error, "leitura das estatisticas de tarefas falhou");

    ApiError::internal(STATS_PATH)
}
