//! Flow of the root route.

use monitorboard_domain::BuildInfo;
use monitorboard_http::time::now_iso8601;

use super::dto::RootResponse;
use crate::service::ProcessInfo;

/// Answers `GET /api/v1` with the identity of the running process.
#[must_use]
pub fn respond(build: &BuildInfo, process: &ProcessInfo) -> RootResponse {
    RootResponse {
        status: "ok",
        app: process.app.clone(),
        version: build.version.clone(),
        timestamp: now_iso8601(),
        environment: process.environment.clone(),
    }
}
