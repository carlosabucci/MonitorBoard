//! Flow of the version route.

use super::dto::VersionResponse;
use monitorboard_domain::BuildInfo;

/// Answers the version route with what the binary knows about itself.
#[must_use]
pub fn respond(build: &BuildInfo) -> VersionResponse {
    VersionResponse::from(build)
}
