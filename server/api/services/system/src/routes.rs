//! Mounts the routes of the service. No business rule lives in this file.

use std::sync::Arc;

use api_http::envelope::ApiResponse;
use axum::Router;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::get;

use crate::domain::{BuildInfo, DatabaseProbe};
use crate::modules::health::{dto::HealthResponse, flow as health_flow};
use crate::modules::version::{dto::VersionResponse, flow as version_flow};

/// State the routes of this service read.
#[derive(Clone)]
pub struct AppState {
    /// Database the process talks to.
    pub probe: Arc<dyn DatabaseProbe>,
    /// Identity of the running binary.
    pub build: BuildInfo,
}

impl AppState {
    /// Builds the state from a probe and the build identity.
    #[must_use]
    pub fn new(probe: Arc<dyn DatabaseProbe>, build: BuildInfo) -> Self {
        Self { probe, build }
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/version", get(version))
        .with_state(state)
}

async fn health(State(state): State<AppState>) -> (StatusCode, ApiResponse<HealthResponse>) {
    let (status, body) = health_flow::respond(state.probe.as_ref(), &state.build);
    (status, ApiResponse::new(body))
}

async fn version(State(state): State<AppState>) -> ApiResponse<VersionResponse> {
    ApiResponse::new(version_flow::respond(&state.build))
}
