//! Flow of the manifest route: read the file the updater reads.

use std::path::Path;

use crate::service::UpdatesError;

/// File the updater reads, at the root of the updates directory.
pub const MANIFEST: &str = "update-manifest.json";

/// Reads the manifest, unmapped: the `NestJS` answers the parsed file as it is.
///
/// # Errors
///
/// Returns [`UpdatesError::NoManifest`] when the file is missing, is not JSON or has no
/// version — the updater treats all three as "no update configured".
pub fn read(directory: &Path) -> Result<serde_json::Value, UpdatesError> {
    let raw = std::fs::read_to_string(directory.join(MANIFEST))
        .map_err(|_error| UpdatesError::NoManifest)?;
    let manifest: serde_json::Value =
        serde_json::from_str(&raw).map_err(|_error| UpdatesError::NoManifest)?;

    if version(&manifest).is_none() {
        return Err(UpdatesError::NoManifest);
    }

    Ok(manifest)
}

/// Version the manifest announces, when it announces one.
#[must_use]
pub fn version(manifest: &serde_json::Value) -> Option<&str> {
    manifest
        .get("version")
        .and_then(serde_json::Value::as_str)
        .filter(|version| !version.is_empty())
}
