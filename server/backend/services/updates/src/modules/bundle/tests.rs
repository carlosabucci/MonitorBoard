#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::fs;
use std::path::PathBuf;

use super::flows::{file_name, path};
use crate::service::UpdatesError;

/// Um diretório de trabalho só deste teste, apagado no fim.
struct Diretorio(PathBuf);

impl Diretorio {
    fn novo(nome: &str) -> Self {
        let caminho = std::env::temp_dir().join(format!("updates-bundle-{nome}"));
        let _ = fs::remove_dir_all(&caminho);
        fs::create_dir_all(caminho.join("releases")).unwrap();

        Self(caminho)
    }
}

impl Drop for Diretorio {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn manifesto(versao: &str) -> serde_json::Value {
    serde_json::json!({ "version": versao })
}

#[test]
fn the_windows_bundle_is_the_nsis_zip() {
    assert_eq!(
        file_name(&manifesto("1.0.1"), "windows").unwrap(),
        "MonitorBoard_1.0.1.nsis.zip"
    );
}

#[test]
fn the_other_platforms_take_the_tar_gz() {
    assert_eq!(
        file_name(&manifesto("1.0.1"), "darwin").unwrap(),
        "MonitorBoard_1.0.1.tar.gz"
    );
    assert_eq!(
        file_name(&manifesto("1.0.1"), "linux").unwrap(),
        "MonitorBoard_1.0.1.tar.gz"
    );
}

#[test]
fn a_manifest_without_version_names_no_file() {
    assert_eq!(
        file_name(&serde_json::json!({}), "windows"),
        Err(UpdatesError::NoManifest)
    );
}

#[test]
fn the_path_is_the_release_of_the_manifest_version() {
    let diretorio = Diretorio::novo("caminho");
    fs::write(
        diretorio.0.join("releases/MonitorBoard_1.0.1.nsis.zip"),
        b"zip",
    )
    .unwrap();

    let caminho = path(&diretorio.0, &manifesto("1.0.1"), "windows").unwrap();

    assert!(caminho.ends_with("releases/MonitorBoard_1.0.1.nsis.zip"));
}

#[test]
fn a_bundle_that_is_not_on_disk_is_a_404() {
    let diretorio = Diretorio::novo("sem-bundle");

    assert_eq!(
        path(&diretorio.0, &manifesto("9.9.9"), "windows"),
        Err(UpdatesError::MissingBundle)
    );
}
