//! Routes of the service. No business rule lives in this file.

use axum::Router;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{Json, Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::routing::{get, patch};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::Paginated;

use serde_json::Value;

use crate::dto::{RemovedResponse, TaskChartResponse, TaskResponse, TaskStatsResponse};
use crate::identity;
use crate::modules::tasks::dto::{ChartRequest, ListRequest};
use crate::service::TasksService;

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(service: TasksService) -> Router {
    Router::new()
        .route("/tasks", get(list).post(create_task))
        .route("/tasks/stats", get(stats))
        .route("/tasks/chart", get(chart))
        .route("/tasks/{id}", patch(update_task).delete(remove_task))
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

async fn chart(
    State(service): State<TasksService>,
    headers: HeaderMap,
    query: Result<Query<ChartRequest>, QueryRejection>,
) -> Result<ApiResponse<Vec<TaskChartResponse>>, ApiError> {
    let actor = identity::actor(&headers)?;
    let Query(request) = query.map_err(|_| invalid_query())?;

    Ok(ApiResponse::new(
        service.chart(&actor, request.days.as_deref()).await?,
    ))
}

async fn create_task(
    State(service): State<TasksService>,
    headers: HeaderMap,
    body: Result<Json<Value>, JsonRejection>,
) -> Result<(StatusCode, ApiResponse<TaskResponse>), ApiError> {
    let actor = identity::actor(&headers)?;
    let Json(body) = body.map_err(|_| invalid_json())?;

    // `201`, como o POST do Nest.
    Ok((
        StatusCode::CREATED,
        ApiResponse::new(service.create(&actor, &body).await?),
    ))
}

async fn update_task(
    State(service): State<TasksService>,
    headers: HeaderMap,
    Path(id): Path<String>,
    body: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<TaskResponse>, ApiError> {
    let actor = identity::actor(&headers)?;
    let Json(body) = body.map_err(|_| invalid_json())?;

    Ok(ApiResponse::new(service.update(&actor, &id, &body).await?))
}

async fn remove_task(
    State(service): State<TasksService>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<ApiResponse<RemovedResponse>, ApiError> {
    let actor = identity::actor(&headers)?;

    Ok(ApiResponse::new(service.remove(&actor, &id).await?))
}

/// `400` for a body that is not JSON, the status the body parser answers today.
fn invalid_json() -> ApiError {
    ApiError::new(StatusCode::BAD_REQUEST, "JSON inválido")
}

/// `400` for a query string the route cannot read, such as a repeated parameter.
fn invalid_query() -> ApiError {
    ApiError::new(StatusCode::BAD_REQUEST, "Parâmetro de consulta inválido")
}
