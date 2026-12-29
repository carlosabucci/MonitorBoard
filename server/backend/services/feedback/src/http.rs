//! Rotas de feedback: o relato e a lista de acesso.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, State};
use axum::routing::{delete, get};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{
    AccessEntryResponse, CheckResponse, EligibleUserResponse, FeedbackDetailResponse,
    FeedbackResponse, GrantedEntryResponse,
};
use crate::service::{FeedbackError, FeedbackService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct FeedbackState {
    service: FeedbackService,
    authenticator: Authenticator,
}

impl FeedbackState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: FeedbackService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<FeedbackState> for Authenticator {
    fn from_ref(state: &FeedbackState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<FeedbackState> for FeedbackService {
    fn from_ref(state: &FeedbackState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: FeedbackState) -> Router {
    Router::new()
        .route("/feedback/access/check", get(check_access))
        .route("/feedback/access/users", get(access_users))
        .route("/feedback/access", get(access_list).post(grant))
        .route("/feedback/access/{userId}", delete(revoke))
        .route("/feedback", get(list).post(create))
        .route("/feedback/{id}/status", axum::routing::patch(update_status))
        .route("/feedback/{id}", delete(remove))
        .with_state(state)
}

/// O `@Auth()` sem permissão do controller: qualquer sessão passa, o módulo decide.
fn sessao() -> Requirement {
    Requirement::none()
}

async fn check_access(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<CheckResponse>, ApiError> {
    require(&user, &sessao())?;

    let (has_access, is_owner) = service
        .check_access(&user.id, user.role)
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(ApiResponse::new(CheckResponse {
        has_access,
        is_owner,
    }))
}

async fn access_list(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<AccessEntryResponse>>, ApiError> {
    require(&user, &sessao())?;

    let lista = service
        .access_list(user.role)
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(ApiResponse::new(
        lista.iter().map(AccessEntryResponse::from).collect(),
    ))
}

async fn access_users(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<EligibleUserResponse>>, ApiError> {
    require(&user, &sessao())?;

    let usuarios = service
        .eligible_users(user.role)
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(ApiResponse::new(
        usuarios.iter().map(EligibleUserResponse::from).collect(),
    ))
}

async fn grant(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<GrantedEntryResponse>, ApiError> {
    require(&user, &sessao())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let alvo = corpo.get("userId").and_then(Value::as_str).unwrap_or("");

    let entrada = service
        .grant(alvo, &user.id, user.role, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(Created::new(GrantedEntryResponse::from(&entrada)))
}

async fn revoke(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
    Path(alvo): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &sessao())?;

    let mensagem = service
        .revoke(&alvo, user.role)
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

async fn list(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<FeedbackResponse>>, ApiError> {
    require(&user, &sessao())?;

    let feedbacks = service
        .list(&user.id, user.role)
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(ApiResponse::new(
        feedbacks.iter().map(FeedbackResponse::from).collect(),
    ))
}

async fn create(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<FeedbackResponse>, ApiError> {
    require(&user, &sessao())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let feedback = service
        .create(&corpo, &user.id, user.role, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(Created::new(FeedbackResponse::from(&feedback)))
}

async fn update_status(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<FeedbackDetailResponse>, ApiError> {
    require(&user, &sessao())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let feedback = service
        .update_status(&id, &corpo, user.role, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(ApiResponse::new(FeedbackDetailResponse::from(&feedback)))
}

async fn remove(
    State(service): State<FeedbackService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &sessao())?;

    let mensagem = service
        .delete(&id, &user.id, user.role)
        .await
        .map_err(|erro| feedback_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

/// Falha do módulo virando resposta: 404, 403, 409 para conflito, 400 para corpo,
/// 503 para banco.
fn feedback_error(error: &FeedbackError) -> ApiError {
    match error {
        FeedbackError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        FeedbackError::NotFound(_) => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        FeedbackError::Forbidden(_) => ApiError::forbidden(error.to_string()),
        FeedbackError::Conflict(_) => {
            ApiError::new(axum::http::StatusCode::CONFLICT, error.to_string())
        }
        FeedbackError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
