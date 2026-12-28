//! Routes of the service. No business rule lives in this file.

use axum::Router;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::get;
use monitorboard_http::envelope::ApiResponse;

use crate::dto::{HealthResponse, VersionResponse};
use crate::service::SystemService;

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(service: SystemService) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/version", get(version))
        .with_state(service)
}

async fn health(State(service): State<SystemService>) -> (StatusCode, ApiResponse<HealthResponse>) {
    let (status, body) = service.health().await;
    (status, ApiResponse::new(body))
}

async fn version(State(service): State<SystemService>) -> ApiResponse<VersionResponse> {
    ApiResponse::new(service.version())
}
