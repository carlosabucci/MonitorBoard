//! Routes of the service. No business rule lives in this file.

use axum::Router;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::get;
use monitorboard_http::envelope::ApiResponse;

use crate::dto::{HealthResponse, LiveResponse, ReadyResponse, RootResponse, VersionResponse};
use crate::service::SystemService;

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(service: SystemService) -> Router {
    Router::new()
        .route("/", get(root))
        .route("/health", get(health))
        .route("/health/live", get(live))
        .route("/health/ready", get(ready))
        .route("/version", get(version))
        .with_state(service)
}

/// A raiz e as rotas de saúde respondem no envelope como as outras: o
/// `TransformInterceptor` do Nest embrulha **todo** corpo de sucesso, inclusive o destas
/// rotas. Quem lê o corpo direto é a sonda do cluster, que só olha o código HTTP.
async fn root(State(service): State<SystemService>) -> ApiResponse<RootResponse> {
    ApiResponse::new(service.root())
}

async fn health(State(service): State<SystemService>) -> (StatusCode, ApiResponse<HealthResponse>) {
    let (status, body) = service.health().await;
    (status, ApiResponse::new(body))
}

async fn live(State(service): State<SystemService>) -> ApiResponse<LiveResponse> {
    ApiResponse::new(service.live())
}

async fn ready(State(service): State<SystemService>) -> (StatusCode, ApiResponse<ReadyResponse>) {
    let (status, body) = service.ready().await;
    (status, ApiResponse::new(body))
}

async fn version(State(service): State<SystemService>) -> ApiResponse<VersionResponse> {
    ApiResponse::new(service.version())
}
