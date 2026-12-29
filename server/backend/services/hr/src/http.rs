//! Rotas de RH: notas, vagas, pulse e kudos.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, Query, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use std::collections::HashMap;
use time::OffsetDateTime;

use crate::dto::{
    HiringRoleResponse, HrNoteResponse, HrNoteViewResponse, KudosResponse, PulseResponse,
};
use crate::service::{HrError, HrService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct HrState {
    service: HrService,
    authenticator: Authenticator,
}

impl HrState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: HrService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<HrState> for Authenticator {
    fn from_ref(state: &HrState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<HrState> for HrService {
    fn from_ref(state: &HrState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: HrState) -> Router {
    Router::new()
        .route("/hr/notes", get(notes).post(create_note))
        .route("/hr/notes/{id}", axum::routing::delete(delete_note))
        .route("/hr/hiring", get(hiring).post(create_hiring))
        .route("/hr/hiring/{id}", axum::routing::patch(update_hiring))
        .route("/hr/pulse", get(pulse))
        .route("/hr/kudos", axum::routing::post(kudos))
        .with_state(state)
}

/// A permissão que o `@Auth('view:hr_notes')` do Nest exige em todas as rotas.
fn notas() -> Requirement {
    Requirement::permissions([Permission::ViewHrNotes])
}

async fn notes(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<HrNoteViewResponse>>, ApiError> {
    require(&user, &notas())?;

    let assunto = filtro
        .get("subjectId")
        .filter(|valor| !valor.is_empty())
        .map(String::as_str);

    let notas = service
        .notes(assunto)
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(
        notas.iter().map(HrNoteViewResponse::from).collect(),
    ))
}

async fn create_note(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<HrNoteResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let nota = service
        .create_note(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(Created::new(HrNoteResponse::from(&nota)))
}

async fn delete_note(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &notas())?;

    let mensagem = service
        .delete_note(&id, &user.id)
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

async fn hiring(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<HiringRoleResponse>>, ApiError> {
    require(&user, &notas())?;

    let vagas = service.hiring().await.map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(
        vagas.iter().map(HiringRoleResponse::from).collect(),
    ))
}

async fn create_hiring(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<HiringRoleResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let vaga = service
        .create_hiring(&corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(Created::new(HiringRoleResponse::from(&vaga)))
}

async fn update_hiring(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<HiringRoleResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let vaga = service
        .update_hiring(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(ApiResponse::new(HiringRoleResponse::from(&vaga)))
}

async fn pulse(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<PulseResponse>, ApiError> {
    require(&user, &notas())?;

    Ok(ApiResponse::new(
        service.pulse().await.map_err(|erro| hr_error(&erro))?,
    ))
}

async fn kudos(
    State(service): State<HrService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<KudosResponse>, ApiError> {
    require(&user, &notas())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let kudos = service
        .kudos(&user.id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| hr_error(&erro))?;

    Ok(Created::new(KudosResponse::from(&kudos)))
}

/// Falha do módulo virando resposta: 404, 403 para quem não é autor, 400 para corpo,
/// 503 para banco.
fn hr_error(error: &HrError) -> ApiError {
    match error {
        HrError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        HrError::NotFound(_) => ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string()),
        HrError::Forbidden(_) => ApiError::forbidden(error.to_string()),
        HrError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
