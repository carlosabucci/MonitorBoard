//! Routes of the service. No business rule lives in this file.

use axum::Json;
use axum::Router;
use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use monitorboard_http::error::ApiError;

use crate::service::UpdatesService;

/// Header the Tauri updater sends with the `UPDATER_SECRET`.
const TOKEN_HEADER: &str = "x-update-token";

/// The service and the secret that closes the download.
#[derive(Clone)]
pub struct UpdatesState {
    service: UpdatesService,
    secret: String,
}

impl UpdatesState {
    /// Puts the service and the secret together.
    #[must_use]
    pub fn new(service: UpdatesService, secret: impl Into<String>) -> Self {
        Self {
            service,
            secret: secret.into(),
        }
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: UpdatesState) -> Router {
    Router::new()
        .route("/updates/latest", get(latest))
        .route("/updates/download/{platform}", get(download))
        .with_state(state)
}

/// O manifesto sai **fora** do envelope: o controller do Nest responde esta rota com
/// `@Res()`, então o `TransformInterceptor` não a embrulha, e é o arquivo cru que o
/// updater lê. Sem manifesto o `404` vai de corpo vazio, que é o `res.send()` do Nest.
async fn latest(State(state): State<UpdatesState>) -> Response {
    match state.service.manifest() {
        Ok(manifest) => Json(manifest).into_response(),
        Err(_error) => StatusCode::NOT_FOUND.into_response(),
    }
}

/// O download é o arquivo, não JSON: os bytes vão como anexo, com o nome do bundle.
///
/// O corpo é lido inteiro antes de sair. O bundle tem alguns megabytes e a rota é chamada
/// uma vez por atualização; se o arquivo crescer, o caminho é transmitir em vez de carregar.
async fn download(
    State(state): State<UpdatesState>,
    Path(platform): Path<String>,
    headers: HeaderMap,
) -> Response {
    if !token_matches(&headers, &state.secret) {
        return ApiError::unauthorized("Unauthorized").into_response();
    }

    match state.service.bundle(&platform).await {
        Ok(bundle) => {
            let mut response = Body::from(bundle.bytes).into_response();
            let cabecalhos = response.headers_mut();
            cabecalhos.insert(
                header::CONTENT_TYPE,
                HeaderValue::from_static("application/octet-stream"),
            );

            if let Ok(disposition) =
                HeaderValue::from_str(&format!("attachment; filename=\"{}\"", bundle.file_name))
            {
                cabecalhos.insert(header::CONTENT_DISPOSITION, disposition);
            }

            response
        }
        Err(_error) => ApiError::new(
            StatusCode::NOT_FOUND,
            "Arquivo de atualização não encontrado",
        )
        .into_response(),
    }
}

/// O token que o updater manda é o `UPDATER_SECRET`, comparado como o Nest compara.
fn token_matches(headers: &HeaderMap, secret: &str) -> bool {
    headers
        .get(TOKEN_HEADER)
        .and_then(|value| value.to_str().ok())
        == Some(secret)
}
