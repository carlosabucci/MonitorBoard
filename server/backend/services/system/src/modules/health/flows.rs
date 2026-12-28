//! Flow of the health route: read the dependency state, decide the status.

use axum::http::StatusCode;

use super::dto::HealthResponse;
use monitorboard_domain::{BuildInfo, Health, HealthStatus, ProbeState};

/// Answers the health route; `503` while a wired dependency is down.
#[must_use]
pub fn respond(db: ProbeState, build: &BuildInfo) -> (StatusCode, HealthResponse) {
    let health = Health::check(db, build);

    let status = match health.status {
        HealthStatus::Ok => StatusCode::OK,
        HealthStatus::Degraded => StatusCode::SERVICE_UNAVAILABLE,
    };

    (status, HealthResponse::from(health))
}
