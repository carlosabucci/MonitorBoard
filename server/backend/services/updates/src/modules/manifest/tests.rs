#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::fs;
use std::path::PathBuf;

use super::flows::{read, version};
use crate::service::UpdatesError;

/// Um diretório de trabalho só deste teste, apagado no fim.
struct Diretorio(PathBuf);

impl Diretorio {
    fn novo(nome: &str) -> Self {
        let caminho = std::env::temp_dir().join(format!("updates-teste-{nome}"));
        let _ = fs::remove_dir_all(&caminho);
        fs::create_dir_all(&caminho).unwrap();

        Self(caminho)
    }

    fn escrever(&self, nome: &str, conteudo: &str) {
        fs::write(self.0.join(nome), conteudo).unwrap();
    }
}

impl Drop for Diretorio {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn reads_the_manifest_as_the_nest_answers() {
    let diretorio = Diretorio::novo("manifesto");
    diretorio.escrever(
        "update-manifest.json",
        r#"{"version":"1.0.0","notes":"primeira","pub_date":"2026-03-02T00:00:00Z","extra":1}"#,
    );

    let manifesto = read(&diretorio.0).unwrap();

    assert_eq!(manifesto["version"], serde_json::json!("1.0.0"));
    assert_eq!(
        manifesto["pub_date"],
        serde_json::json!("2026-03-02T00:00:00Z")
    );
    assert_eq!(
        manifesto["extra"],
        serde_json::json!(1),
        "chave que o updater passar a ler não se perde"
    );
}

#[test]
fn a_missing_manifest_is_no_update_configured() {
    let diretorio = Diretorio::novo("sem-manifesto");

    assert_eq!(read(&diretorio.0), Err(UpdatesError::NoManifest));
}

#[test]
fn a_manifest_without_version_is_no_update_configured() {
    let diretorio = Diretorio::novo("sem-versao");
    diretorio.escrever("update-manifest.json", r#"{"version":"","notes":"x"}"#);

    assert_eq!(read(&diretorio.0), Err(UpdatesError::NoManifest));
}

#[test]
fn a_manifest_that_is_not_json_is_no_update_configured() {
    let diretorio = Diretorio::novo("quebrado");
    diretorio.escrever("update-manifest.json", "isto não é json");

    assert_eq!(read(&diretorio.0), Err(UpdatesError::NoManifest));
}

#[test]
fn the_version_comes_from_the_file() {
    let manifesto = serde_json::json!({ "version": "1.0.1" });

    assert_eq!(version(&manifesto), Some("1.0.1"));
    assert_eq!(version(&serde_json::json!({})), None);
}
