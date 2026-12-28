//! Routes of the service. No business rule lives in this file.

use axum::Router;
use axum::extract::rejection::QueryRejection;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::routing::get;
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::Paginated;

use crate::TASKS_PATH;
use crate::dto::{TaskResponse, TaskStatsResponse};
use crate::identity;
use crate::modules::tasks::dto::ListRequest;
use crate::service::TasksService;

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(service: TasksService) -> Router {
    Router::new()
        .route("/tasks", get(list))
        .route("/tasks/stats", get(stats))
        .with_state(service)
}

async fn list(
    State(service): State<TasksService>,
    headers: HeaderMap,
    query: Result<Query<ListRequest>, QueryRejection>,
) -> Result<ApiResponse<Paginated<TaskResponse>>, ApiError> {
    let actor = identity::actor(&headers)?;
    let Query(request) = query.map_err(|_| invalid_query())?;
    let body = service.list(&actor, request).await?;

    Ok(ApiResponse::new(body))
}

async fn stats(
    State(service): State<TasksService>,
    headers: HeaderMap,
) -> Result<ApiResponse<TaskStatsResponse>, ApiError> {
    let actor = identity::actor(&headers)?;

    Ok(ApiResponse::new(service.stats(&actor).await?))
}

/// `400` for a query string the route cannot read, such as a repeated parameter.
fn invalid_query() -> ApiError {
    ApiError::new(
        StatusCode::BAD_REQUEST,
        "Bad Request",
        "Parâmetro de consulta inválido",
        TASKS_PATH,
    )
}
