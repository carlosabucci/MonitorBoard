//! Body of the health routes: the panel, the liveness and the readiness.

use serde::Serialize;

use monitorboard_domain::Health;

/// Answer of `GET /api/v1/health`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct HealthResponse {
    /// `ok` or `degraded`.
    pub status: &'static str,
    /// `up`, `down` or `not_configured`.
    pub db: &'static str,
    /// Version of the binary.
    pub version: String,
    /// Commit of the binary.
    pub commit: String,
}

impl From<Health> for HealthResponse {
    fn from(health: Health) -> Self {
        Self {
            status: health.status.as_str(),
            db: health.db.as_str(),
            version: health.version,
            commit: health.commit,
        }
    }
}

/// Answer of `GET /api/v1/health/live`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LiveResponse {
    /// Always `ok`: a process that answers is alive.
    pub status: &'static str,
    /// When the answer was produced, ISO-8601 in UTC.
    pub timestamp: String,
}

/// The database check the readiness route runs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseCheck {
    /// `ok` or `down`.
    pub status: &'static str,
    /// How long the probe took, in milliseconds.
    pub latency_ms: u64,
}

/// The checks the readiness route ran.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ReadyChecks {
    /// State of the database.
    pub database: DatabaseCheck,
}

/// Answer of `GET /api/v1/health/ready`.
///
/// `checks` is present when the probe ran, and `detail` when the `503` is the shutdown
/// or a database that is not wired — there is nothing to report about a dependency
/// that was not asked, which is the shape the `NestJS` answers too.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ReadyResponse {
    /// `ok` or `down`.
    pub status: &'static str,
    /// When the answer was produced, ISO-8601 in UTC.
    pub timestamp: String,
    /// The checks, when the probe ran.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub checks: Option<ReadyChecks>,
    /// Why the answer is `down`, when the reason is not the database state.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<&'static str>,
}
