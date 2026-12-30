//! Rotas de projeto: lista, detalhe, criação, edição e remoção.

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

use crate::dto::{ProjectCardResponse, ProjectResponse};
use crate::service::{ProjectError, ProjectService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct ProjectState {
    service: ProjectService,
    authenticator: Authenticator,
}

impl ProjectState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: ProjectService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<ProjectState> for Authenticator {
    fn from_ref(state: &ProjectState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<ProjectState> for ProjectService {
    fn from_ref(state: &ProjectState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: ProjectState) -> Router {
    Router::new()
        .route("/projects", get(list).post(create))
        .route("/projects/{id}", get(find).patch(update).delete(remove))
        .with_state(state)
}

async fn list(
    State(service): State<ProjectService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<ProjectCardResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let projetos = service.list().await.map_err(|erro| project_error(&erro))?;
    let agora = OffsetDateTime::now_utc();

    Ok(ApiResponse::new(
        projetos
            .iter()
            .map(|projeto| ProjectCardResponse::new(projeto, agora))
            .collect::<Vec<_>>(),
    ))
}

async fn find(
    State(service): State<ProjectService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<ProjectResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let projeto = service
        .find(&id)
        .await
        .map_err(|erro| project_error(&erro))?;

    Ok(ApiResponse::new(ProjectResponse::from(&projeto)))
}

async fn create(
    State(service): State<ProjectService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<ProjectResponse>, ApiError> {
    require(
        &user,
        &Requirement::permissions([Permission::ManageProjects]),
    )?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let projeto = service
        .create(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| project_error(&erro))?;

    Ok(Created::new(ProjectResponse::from(&projeto)))
}

async fn update(
    State(service): State<ProjectService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<ProjectResponse>, ApiError> {
    require(
        &user,
        &Requirement::permissions([Permission::ManageProjects]),
    )?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let projeto = service
        .update(&id, &corpo)
        .await
        .map_err(|erro| project_error(&erro))?;

    Ok(ApiResponse::new(ProjectResponse::from(&projeto)))
}

async fn remove(
    State(service): State<ProjectService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(
        &user,
        &Requirement::permissions([Permission::ManageProjects]),
    )?;

    let mensagem = service
        .remove(&id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| project_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

/// Falha do módulo virando resposta: 404 para projeto, 400 para corpo, 503 para banco.
fn project_error(error: &ProjectError) -> ApiError {
    match error {
        ProjectError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        ProjectError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        ProjectError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
