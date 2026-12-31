//! Flow of the download route: name the file the manifest points at.

use std::path::{Path, PathBuf};

use crate::modules::manifest::flows as manifest_flows;
use crate::service::UpdatesError;

/// Directory the bundles live in, under the updates directory.
pub const RELEASES: &str = "releases";

/// Name of the bundle for `platform`, the same the `NestJS` builds.
///
/// `windows` baixa o `.nsis.zip`; as outras plataformas, o `.tar.gz`.
///
/// # Errors
///
/// Returns [`UpdatesError::NoManifest`] when there is no manifest to name the version.
pub fn file_name(manifest: &serde_json::Value, platform: &str) -> Result<String, UpdatesError> {
    let version = manifest_flows::version(manifest).ok_or(UpdatesError::NoManifest)?;
    let extension = if platform == "windows" {
        "nsis.zip"
    } else {
        "tar.gz"
    };

    Ok(format!("MonitorBoard_{version}.{extension}"))
}

/// Path of the bundle on disk, checked against what is there.
///
/// # Errors
///
/// Returns [`UpdatesError::NoManifest`] without a version and
/// [`UpdatesError::MissingBundle`] when the file the manifest names is not on disk.
pub fn path(
    directory: &Path,
    manifest: &serde_json::Value,
    platform: &str,
) -> Result<PathBuf, UpdatesError> {
    let path = directory
        .join(RELEASES)
        .join(file_name(manifest, platform)?);

    if !path.is_file() {
        return Err(UpdatesError::MissingBundle);
    }

    Ok(path)
}
