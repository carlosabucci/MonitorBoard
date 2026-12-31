//! Use cases of the service: read the manifest, find the bundle.

use std::path::{Path, PathBuf};

use crate::modules::bundle::flows as bundle_flows;
use crate::modules::manifest::flows as manifest_flows;

/// Why the updater could not answer.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum UpdatesError {
    /// The manifest is missing, unreadable, or has no version.
    #[error("nenhuma versão configurada")]
    NoManifest,
    /// The manifest points at a bundle that is not on disk.
    #[error("arquivo de atualização não encontrado")]
    MissingBundle,
}

/// The bundle a platform downloads.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bundle {
    /// Name the file goes out with, which is the one on disk.
    pub file_name: String,
    /// Bytes of the file.
    pub bytes: Vec<u8>,
}

/// Where the manifest and the bundles live, and the use cases over them.
#[derive(Debug, Clone)]
pub struct UpdatesService {
    directory: PathBuf,
}

impl UpdatesService {
    /// Reads the updater files from `directory`: `update-manifest.json` and `releases/`.
    #[must_use]
    pub fn new(directory: impl Into<PathBuf>) -> Self {
        Self {
            directory: directory.into(),
        }
    }

    /// Directory the service reads from.
    #[must_use]
    pub fn directory(&self) -> &Path {
        &self.directory
    }

    /// The manifest as the updater reads it, unmapped, like the `NestJS` answers.
    ///
    /// # Errors
    ///
    /// Returns [`UpdatesError::NoManifest`] when the file is missing, unreadable or has no
    /// version: the updater treats all three as "no update configured".
    pub fn manifest(&self) -> Result<serde_json::Value, UpdatesError> {
        manifest_flows::read(&self.directory)
    }

    /// The bundle of `platform`, or [`UpdatesError::MissingBundle`] when it is not on disk.
    ///
    /// # Errors
    ///
    /// Returns [`UpdatesError::NoManifest`] when there is no manifest to name the version,
    /// and [`UpdatesError::MissingBundle`] when the file the manifest points at is absent.
    pub async fn bundle(&self, platform: &str) -> Result<Bundle, UpdatesError> {
        let manifest = self.manifest()?;
        let path = bundle_flows::path(&self.directory, &manifest, platform)?;
        let bytes = tokio::fs::read(&path)
            .await
            .map_err(|_error| UpdatesError::MissingBundle)?;
        let file_name = bundle_flows::file_name(&manifest, platform)?;

        Ok(Bundle { file_name, bytes })
    }
}
