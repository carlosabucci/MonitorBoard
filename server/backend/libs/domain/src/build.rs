//! Identity of the running binary.

/// Version, commit and build time the process reports about itself.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct BuildInfo {
    /// Version of the crate that built the binary.
    pub version: String,
    /// Commit the binary was built from, or `unknown`.
    pub commit: String,
    /// Instant of the build, ISO-8601, or `unknown`.
    pub built_at: String,
}

impl BuildInfo {
    /// Builds the identity from the values the binary knows at compile time.
    #[must_use]
    pub fn new(
        version: impl Into<String>,
        commit: impl Into<String>,
        built_at: impl Into<String>,
    ) -> Self {
        Self {
            version: version.into(),
            commit: commit.into(),
            built_at: built_at.into(),
        }
    }
}
