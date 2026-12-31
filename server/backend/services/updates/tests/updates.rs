#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::fs;
use std::path::PathBuf;

use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_updates::UpdatesService;
use monitorboard_updates::http::{UpdatesState, router};
use serde_json::Value;
use tower::ServiceExt;

const SEGREDO: &str = "contrato-segredo-16";

/// Um diretório de trabalho só deste teste, apagado no fim.
struct Diretorio(PathBuf);

impl Diretorio {
    fn novo(nome: &str) -> Self {
        let caminho = std::env::temp_dir().join(format!("updates-http-{nome}"));
        let _ = fs::remove_dir_all(&caminho);
        fs::create_dir_all(caminho.join("releases")).unwrap();

        Self(caminho)
    }

    fn escrever(&self, nome: &str, conteudo: &[u8]) {
        fs::write(self.0.join(nome), conteudo).unwrap();
    }
}

impl Drop for Diretorio {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn app(diretorio: &Diretorio) -> axum::Router {
    router(UpdatesState::new(
        UpdatesService::new(&diretorio.0),
        SEGREDO,
    ))
}

async fn pedir(app: &axum::Router, caminho: &str, token: Option<&str>) -> (StatusCode, Value) {
    let mut request = Request::builder().uri(caminho);

    if let Some(token) = token {
        request = request.header("x-update-token", token);
    }

    let response = app
        .clone()
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap();

    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let corpo = serde_json::from_slice(&bytes).unwrap_or(Value::Null);

    (status, corpo)
}

fn manifesto() -> &'static [u8] {
    br#"{"version":"1.0.1","notes":"correcoes","pub_date":"2026-03-02T00:00:00Z","platforms":{}}"#
}

#[tokio::test]
async fn the_manifest_answers_bare() {
    let diretorio = Diretorio::novo("manifesto");
    diretorio.escrever("update-manifest.json", manifesto());

    let (status, corpo) = pedir(&app(&diretorio), "/updates/latest", None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(corpo["version"], Value::from("1.0.1"));
    assert_eq!(corpo["pub_date"], Value::from("2026-03-02T00:00:00Z"));
    assert!(
        corpo.get("success").is_none(),
        "o Nest responde esta rota com @Res, fora do envelope: {corpo}"
    );
}

#[tokio::test]
async fn without_a_manifest_the_answer_is_404_with_no_body() {
    let diretorio = Diretorio::novo("sem-manifesto");

    let response = app(&diretorio)
        .oneshot(
            Request::builder()
                .uri("/updates/latest")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(bytes.is_empty(), "o Nest responde 404 de corpo vazio");
}

#[tokio::test]
async fn the_download_without_the_token_is_401() {
    let diretorio = Diretorio::novo("sem-token");
    diretorio.escrever("update-manifest.json", manifesto());

    let (status, corpo) = pedir(&app(&diretorio), "/updates/download/windows", None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(corpo["message"], Value::from("Unauthorized"));
}

#[tokio::test]
async fn the_download_with_a_wrong_token_is_401() {
    let diretorio = Diretorio::novo("token-errado");
    diretorio.escrever("update-manifest.json", manifesto());

    let (status, _corpo) = pedir(
        &app(&diretorio),
        "/updates/download/windows",
        Some("outro-segredo"),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn the_download_sends_the_bundle_as_an_attachment() {
    let diretorio = Diretorio::novo("bundle");
    diretorio.escrever("update-manifest.json", manifesto());
    diretorio.escrever(
        "releases/MonitorBoard_1.0.1.nsis.zip",
        b"conteudo do bundle",
    );

    let response = app(&diretorio)
        .oneshot(
            Request::builder()
                .uri("/updates/download/windows")
                .header("x-update-token", SEGREDO)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    let status = response.status();
    let tipo = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|valor| valor.to_str().ok())
        .map(str::to_owned);
    let disposicao = response
        .headers()
        .get(header::CONTENT_DISPOSITION)
        .and_then(|valor| valor.to_str().ok())
        .map(str::to_owned);
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    assert_eq!(status, StatusCode::OK);
    assert_eq!(tipo.as_deref(), Some("application/octet-stream"));
    assert_eq!(
        disposicao.as_deref(),
        Some("attachment; filename=\"MonitorBoard_1.0.1.nsis.zip\"")
    );
    assert_eq!(&bytes[..], b"conteudo do bundle");
}

#[tokio::test]
async fn a_bundle_that_is_not_on_disk_is_404_with_the_message() {
    let diretorio = Diretorio::novo("sem-bundle");
    diretorio.escrever("update-manifest.json", manifesto());

    let (status, corpo) = pedir(&app(&diretorio), "/updates/download/darwin", Some(SEGREDO)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        corpo["message"],
        Value::from("Arquivo de atualização não encontrado")
    );
}
