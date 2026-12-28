//! Body of the version route.

use serde::Serialize;

use monitorboard_domain::BuildInfo;

/// Answer of `GET /api/v1/version`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionResponse {
    /// Version of the binary.
    pub version: String,
    /// Commit the binary was built from.
    pub commit: String,
    /// Instant of the build, ISO-8601.
    pub built_at: String,
}

impl From<&BuildInfo> for VersionResponse {
    fn from(build: &BuildInfo) -> Self {
        Self {
            version: build.version.clone(),
            commit: build.commit.clone(),
            built_at: build.built_at.clone(),
        }
    }
}
