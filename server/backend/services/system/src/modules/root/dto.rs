//! Body of the root route.

use serde::Serialize;

/// Answer of `GET /api/v1`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RootResponse {
    /// Always `ok`: a process that answers is up.
    pub status: &'static str,
    /// Name the API calls itself, `Inserth API` by default.
    pub app: String,
    /// Version of the binary.
    pub version: String,
    /// When the answer was produced, ISO-8601 in UTC.
    pub timestamp: String,
    /// Environment it is serving: `development`, `test` or `production`.
    pub environment: String,
}
