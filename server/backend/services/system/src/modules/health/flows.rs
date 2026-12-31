//! Flows of the health routes: read the dependency state, decide the status.

use std::time::Duration;

use axum::http::StatusCode;

use super::dto::{DatabaseCheck, HealthResponse, LiveResponse, ReadyChecks, ReadyResponse};
use monitorboard_domain::{BuildInfo, Health, HealthStatus, ProbeState};
use monitorboard_http::time::now_iso8601;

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

/// Answers `GET /api/v1/health/live`: a process that answers is alive.
#[must_use]
pub fn live() -> LiveResponse {
    LiveResponse {
        status: "ok",
        timestamp: now_iso8601(),
    }
}

/// Answers `GET /api/v1/health/ready`.
///
/// `None` means the process is draining: the shutdown wins over the database check,
/// because a process that is leaving is not ready even when the database answers.
/// The probe carries its own latency, and a database that is not wired answers `503`
/// with the reason instead of a check: the `NestJS` cannot be in that state, and the
/// process without `DATABASE_URL` serves no data route.
#[must_use]
pub fn ready(check: Option<(ProbeState, Duration)>) -> (StatusCode, ReadyResponse) {
    let Some((db, latency)) = check else {
        return down(Some("desligando"));
    };

    match db {
        ProbeState::Up => (
            StatusCode::OK,
            ReadyResponse {
                status: "ok",
                timestamp: now_iso8601(),
                checks: Some(ReadyChecks {
                    database: DatabaseCheck {
                        status: "ok",
                        latency_ms: millis(latency),
                    },
                }),
                detail: None,
            },
        ),
        ProbeState::Down => (
            StatusCode::SERVICE_UNAVAILABLE,
            ReadyResponse {
                status: "down",
                timestamp: now_iso8601(),
                checks: Some(ReadyChecks {
                    database: DatabaseCheck {
                        status: "down",
                        latency_ms: millis(latency),
                    },
                }),
                detail: None,
            },
        ),
        ProbeState::NotConfigured => down(Some("banco não configurado")),
    }
}

/// The `503` that carries a reason instead of a check.
fn down(detail: Option<&'static str>) -> (StatusCode, ReadyResponse) {
    (
        StatusCode::SERVICE_UNAVAILABLE,
        ReadyResponse {
            status: "down",
            timestamp: now_iso8601(),
            checks: None,
            detail,
        },
    )
}

/// Milliseconds of the probe, the `latencyMs` the `NestJS` reports.
fn millis(latency: Duration) -> u64 {
    u64::try_from(latency.as_millis()).unwrap_or(u64::MAX)
}
