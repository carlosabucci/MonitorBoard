//! Use cases of the service: read the dependencies, answer health, readiness and version.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Instant;

use axum::http::StatusCode;
use monitorboard_domain::{BuildInfo, DatabaseProbe};

use crate::dto::{HealthResponse, LiveResponse, ReadyResponse, RootResponse, VersionResponse};
use crate::modules::health::flows as health_flows;
use crate::modules::root::flows as root_flows;
use crate::modules::version::flows as version_flows;

/// Flag shared with the composition root: true from the shutdown signal on.
///
/// It is what `GET /health/ready` reads to answer `503` while the process is leaving,
/// the same `desligandoAgora` the `NestJS` `ShutdownService` exposes (#841). The
/// composition root keeps a clone and flips it when the signal arrives.
#[derive(Debug, Clone, Default)]
pub struct Draining(Arc<AtomicBool>);

impl Draining {
    /// A flag that starts `false`: the process is serving.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Marks the process as leaving; `/health/ready` starts answering `503`.
    pub fn begin(&self) {
        self.0.store(true, Ordering::SeqCst);
    }

    /// Whether the shutdown signal already arrived.
    #[must_use]
    pub fn is_draining(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
}

/// What the process says about itself on `GET /api/v1`: the name and the environment.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProcessInfo {
    /// Name the API calls itself, `APP_NAME` in the `NestJS` (`Inserth API` by default).
    pub app: String,
    /// Environment it is serving: `development`, `test` or `production`.
    pub environment: String,
}

impl ProcessInfo {
    /// Names the process for the routes that describe it.
    #[must_use]
    pub fn new(app: impl Into<String>, environment: impl Into<String>) -> Self {
        Self {
            app: app.into(),
            environment: environment.into(),
        }
    }
}

/// State and use cases of the service.
#[derive(Clone)]
pub struct SystemService {
    probe: Arc<dyn DatabaseProbe>,
    build: BuildInfo,
    process: ProcessInfo,
    draining: Draining,
}

impl SystemService {
    /// Builds the service from the database probe, the build identity, the process
    /// identity and the shutdown flag.
    #[must_use]
    pub fn new(
        probe: Arc<dyn DatabaseProbe>,
        build: BuildInfo,
        process: ProcessInfo,
        draining: Draining,
    ) -> Self {
        Self {
            probe,
            build,
            process,
            draining,
        }
    }

    /// Health of the process; `503` while a wired dependency is down.
    pub async fn health(&self) -> (StatusCode, HealthResponse) {
        let db = self.probe.check().await;
        health_flows::respond(db, &self.build)
    }

    /// Liveness: while the process answers, it is alive.
    #[must_use]
    pub fn live(&self) -> LiveResponse {
        health_flows::live()
    }

    /// Readiness: `503` while the process drains, the database is out or it is not wired.
    ///
    /// A draining process does not ask the database: it is leaving either way, and the
    /// `NestJS` short-circuits the same way.
    pub async fn ready(&self) -> (StatusCode, ReadyResponse) {
        if self.draining.is_draining() {
            return health_flows::ready(None);
        }

        let started = Instant::now();
        let db = self.probe.check().await;

        health_flows::ready(Some((db, started.elapsed())))
    }

    /// Identity of the running process, the body of `GET /api/v1`.
    #[must_use]
    pub fn root(&self) -> RootResponse {
        root_flows::respond(&self.build, &self.process)
    }

    /// Identity of the running binary.
    #[must_use]
    pub fn version(&self) -> VersionResponse {
        version_flows::respond(&self.build)
    }
}
