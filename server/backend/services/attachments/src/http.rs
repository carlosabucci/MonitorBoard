//! As rotas do anexo privado.

use std::collections::HashMap;

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, Query, State};
use axum::routing::{delete, get, post};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{CompleteResponse, UploadUrlResponse, UrlResponse};
use crate::service::{AttachmentsError, AttachmentsService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct AttachmentsState {
    service: AttachmentsService,
    authenticator: Authenticator,
}

impl AttachmentsState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: AttachmentsService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<AttachmentsState> for Authenticator {
    fn from_ref(state: &AttachmentsState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<AttachmentsState> for AttachmentsService {
    fn from_ref(state: &AttachmentsState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: AttachmentsState) -> Router {
    Router::new()
        .route("/attachments/upload-url", post(upload_url))
        .route("/attachments/{id}/complete", post(complete))
        .route("/attachments/{id}/url", get(url))
        .route("/attachments/{id}", delete(remove))
        .with_state(state)
}

/// A permissão de ler e apagar anexo de outra pessoa.
///
/// A matriz por módulo da #314 ainda não existe; até ela, é a mesma de quem decide
/// pessoas (`manage:users`), e a matriz estreita isto depois.
fn ver_de_outros() -> Requirement {
    Requirement::permissions([Permission::ManageUsers])
}

async fn upload_url(
    State(service): State<AttachmentsService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<UploadUrlResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let objeto = corpo.as_object().ok_or_else(invalid_body)?;

    let texto = |chave: &str| {
        objeto
            .get(chave)
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_owned()
    };

    let byte_size = objeto
        .get("byteSize")
        .and_then(Value::as_i64)
        .unwrap_or_default();

    let now = OffsetDateTime::now_utc();
    let (anexo, url) = service
        .upload_url(
            &user.id,
            &texto("purpose"),
            &texto("contentType"),
            byte_size,
            &texto("filename"),
            now,
        )
        .await
        .map_err(|erro| attachments_error(&erro))?;

    Ok(Created::new(UploadUrlResponse {
        attachment_id: anexo.id,
        upload_url: url,
        expires_at: iso8601(now + time::Duration::seconds(600)),
    }))
}

async fn complete(
    State(service): State<AttachmentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<CompleteResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let sha256 = corpo
        .get("sha256")
        .and_then(Value::as_str)
        .ok_or_else(invalid_body)?;

    let anexo = service
        .complete(&user.id, &id, sha256, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| attachments_error(&erro))?;

    Ok(ApiResponse::new(CompleteResponse {
        id: anexo.id,
        byte_size: anexo.byte_size,
        content_type: anexo.content_type,
    }))
}

async fn url(
    State(service): State<AttachmentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<UrlResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let pode_ver_tudo = monitorboard_auth::check(&user, &ver_de_outros()).is_ok();
    let disposition = filtro
        .get("disposition")
        .map_or("attachment", String::as_str);
    let now = OffsetDateTime::now_utc();

    let url = service
        .url(&user.id, pode_ver_tudo, &id, disposition, now)
        .await
        .map_err(|erro| attachments_error(&erro))?;

    Ok(ApiResponse::new(UrlResponse {
        url,
        expires_at: iso8601(now + time::Duration::seconds(60)),
    }))
}

async fn remove(
    State(service): State<AttachmentsService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &Requirement::none())?;

    let pode_apagar = monitorboard_auth::check(&user, &ver_de_outros()).is_ok();

    service
        .delete(&user.id, pode_apagar, &id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| attachments_error(&erro))?;

    Ok(ApiResponse::new(
        serde_json::json!({ "message": "Anexo removido" }),
    ))
}

/// A falha do módulo no status que o cliente espera.
fn attachments_error(erro: &AttachmentsError) -> ApiError {
    match erro {
        AttachmentsError::Store(_motivo) => ApiError::unavailable("Banco de dados indisponível"),
        AttachmentsError::Unavailable(mensagem) => ApiError::unavailable((*mensagem).to_owned()),
        AttachmentsError::NotFound(mensagem) => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, (*mensagem).to_owned())
        }
        AttachmentsError::Forbidden(mensagem) => ApiError::forbidden((*mensagem).to_owned()),
        AttachmentsError::Conflict(mensagem) => {
            ApiError::new(axum::http::StatusCode::CONFLICT, (*mensagem).to_owned())
        }
        AttachmentsError::Invalid(mensagem) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, (*mensagem).to_owned())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}

/// O instante no formato do Nest.
fn iso8601(instante: OffsetDateTime) -> String {
    instante
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_default()
}
