//! Health of the process: what answers, what does not, and which build is running.

use std::future::Future;
use std::pin::Pin;

use crate::BuildInfo;

/// State of a dependency the process needs.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProbeState {
    /// The dependency answered.
    Up,
    /// The dependency did not answer.
    Down,
    /// The dependency is not wired yet, so it cannot be asked.
    NotConfigured,
}

impl ProbeState {
    /// Name the API answers with.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Up => "up",
            Self::Down => "down",
            Self::NotConfigured => "not_configured",
        }
    }
}

/// Overall state of the process.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HealthStatus {
    /// Every wired dependency answers.
    Ok,
    /// At least one wired dependency is down.
    Degraded,
}

impl HealthStatus {
    /// Name the API answers with.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Ok => "ok",
            Self::Degraded => "degraded",
        }
    }
}

/// Port: a dependency that can report whether it answers.
pub trait DatabaseProbe: Send + Sync {
    /// Checks the dependency now.
    fn check(&self) -> Pin<Box<dyn Future<Output = ProbeState> + Send + '_>>;
}

/// Probe of a process with no database wired yet.
///
/// It exists so the health route is real before `sqlx` lands; the PostgreSQL
/// probe replaces it in the database slice of #19.
#[derive(Debug, Default, Clone, Copy)]
pub struct NoDatabase;

impl DatabaseProbe for NoDatabase {
    fn check(&self) -> Pin<Box<dyn Future<Output = ProbeState> + Send + '_>> {
        Box::pin(std::future::ready(ProbeState::NotConfigured))
    }
}

/// Health of the process.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Health {
    /// Overall state.
    pub status: HealthStatus,
    /// State of the database.
    pub db: ProbeState,
    /// Version of the binary.
    pub version: String,
    /// Commit of the binary.
    pub commit: String,
}

impl Health {
    /// Reads the dependencies and the build identity.
    pub async fn check(probe: &dyn DatabaseProbe, build: &BuildInfo) -> Self {
        let db = probe.check().await;

        Self {
            status: if db == ProbeState::Down {
                HealthStatus::Degraded
            } else {
                HealthStatus::Ok
            },
            db,
            version: build.version.clone(),
            commit: build.commit.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use crate::{BuildInfo, DatabaseProbe, Health, HealthStatus, NoDatabase, ProbeState};

    struct Down;

    impl DatabaseProbe for Down {
        fn check(
            &self,
        ) -> std::pin::Pin<Box<dyn std::future::Future<Output = ProbeState> + Send + '_>> {
            Box::pin(std::future::ready(ProbeState::Down))
        }
    }

    fn build() -> BuildInfo {
        BuildInfo::new("0.1.0", "abc123", "2026-12-28T00:00:00.000Z")
    }

    #[tokio::test]
    async fn without_a_database_the_process_is_ok_and_says_so() {
        let health = Health::check(&NoDatabase, &build()).await;
        assert_eq!(health.status, HealthStatus::Ok);
        assert_eq!(health.db, ProbeState::NotConfigured);
        assert_eq!(health.version, "0.1.0");
        assert_eq!(health.commit, "abc123");
    }

    #[tokio::test]
    async fn a_down_database_degrades_the_process() {
        let health = Health::check(&Down, &build()).await;
        assert_eq!(health.status, HealthStatus::Degraded);
        assert_eq!(health.db.as_str(), "down");
    }
}
