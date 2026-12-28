//! Flow of the health route: read the dependencies, decide the status.

use axum::http::StatusCode;

use super::dto::HealthResponse;
use monitorboard_domain::{BuildInfo, DatabaseProbe, Health, HealthStatus};

/// Answers the health route; `503` while a wired dependency is down.
#[must_use]
pub fn respond(probe: &dyn DatabaseProbe, build: &BuildInfo) -> (StatusCode, HealthResponse) {
    let health = Health::check(probe, build);

    let status = match health.status {
        HealthStatus::Ok => StatusCode::OK,
        HealthStatus::Degraded => StatusCode::SERVICE_UNAVAILABLE,
    };

    (status, HealthResponse::from(health))
}
