//! Body of the health route.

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
