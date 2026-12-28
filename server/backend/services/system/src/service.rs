//! Use cases of the service: read the dependencies, answer health and version.

use std::sync::Arc;

use axum::http::StatusCode;
use monitorboard_domain::{BuildInfo, DatabaseProbe};

use crate::dto::{HealthResponse, VersionResponse};
use crate::modules::health::flows as health_flows;
use crate::modules::version::flows as version_flows;

/// State and use cases of the service.
#[derive(Clone)]
pub struct SystemService {
    probe: Arc<dyn DatabaseProbe>,
    build: BuildInfo,
}

impl SystemService {
    /// Builds the service from the database probe and the build identity.
    #[must_use]
    pub fn new(probe: Arc<dyn DatabaseProbe>, build: BuildInfo) -> Self {
        Self { probe, build }
    }

    /// Health of the process; `503` while a wired dependency is down.
    pub async fn health(&self) -> (StatusCode, HealthResponse) {
        let db = self.probe.check().await;
        health_flows::respond(db, &self.build)
    }

    /// Identity of the running binary.
    #[must_use]
    pub fn version(&self) -> VersionResponse {
        version_flows::respond(&self.build)
    }
}
