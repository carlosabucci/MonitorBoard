//! Rotas de OKR: lista, detalhe, criação, edição e remoção.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{OkrAusente, OkrDetail, OkrResponse};
use crate::service::{OkrError, OkrService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct OkrState {
    service: OkrService,
    authenticator: Authenticator,
}

impl OkrState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: OkrService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<OkrState> for Authenticator {
    fn from_ref(state: &OkrState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<OkrState> for OkrService {
    fn from_ref(state: &OkrState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: OkrState) -> Router {
    Router::new()
        .route("/okr", get(list).post(create))
        .route("/okr/{id}", get(find).patch(update).delete(remove))
        .with_state(state)
}

/// A permissão que o `@Permissions('manage:projects')` do Nest exige na escrita.
fn escrita() -> Requirement {
    Requirement::permissions([Permission::ManageProjects])
}

async fn list(
    State(service): State<OkrService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<OkrResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let okrs = service.list().await.map_err(|erro| okr_error(&erro))?;

    Ok(ApiResponse::new(
        okrs.iter().map(OkrResponse::from).collect::<Vec<_>>(),
    ))
}

async fn find(
    State(service): State<OkrService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<OkrDetail>, ApiError> {
    require(&user, &Requirement::none())?;

    let okr = service.find(&id).await.map_err(|erro| okr_error(&erro))?;

    // O `TransformInterceptor` do Nest troca o `null` do `findUnique` por `{}`:
    // é isso que o app recebe quando o id não existe.
    Ok(ApiResponse::new(match okr {
        Some(okr) => OkrDetail::Encontrado(Box::new(OkrResponse::from(&okr))),
        None => OkrDetail::Ausente(OkrAusente {}),
    }))
}

async fn create(
    State(service): State<OkrService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<OkrResponse>, ApiError> {
    require(&user, &escrita())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let okr = service
        .create(&corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| okr_error(&erro))?;

    Ok(Created::new(OkrResponse::from(&okr)))
}

async fn update(
    State(service): State<OkrService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<OkrResponse>, ApiError> {
    require(&user, &escrita())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let okr = service
        .update(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| okr_error(&erro))?;

    Ok(ApiResponse::new(OkrResponse::from(&okr)))
}

async fn remove(
    State(service): State<OkrService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &escrita())?;

    let mensagem = service.remove(&id).await.map_err(|erro| okr_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

/// Falha do módulo virando resposta: 404 para OKR, 400 para corpo, 503 para banco.
fn okr_error(error: &OkrError) -> ApiError {
    match error {
        OkrError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        OkrError::NotFound => ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string()),
        OkrError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
