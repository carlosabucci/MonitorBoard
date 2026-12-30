//! Rotas do time: membros, contadores, comentários da pessoa e presença.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, State};
use axum::routing::{get, patch};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{PersonCommentResponse, PresenceResponse, TeamMemberResponse, TeamStatsResponse};
use crate::service::{TeamError, TeamService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct TeamState {
    service: TeamService,
    authenticator: Authenticator,
}

impl TeamState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: TeamService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<TeamState> for Authenticator {
    fn from_ref(state: &TeamState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<TeamState> for TeamService {
    fn from_ref(state: &TeamState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: TeamState) -> Router {
    Router::new()
        .route("/team", get(members))
        .route("/team/stats", get(stats))
        .route("/team/status", patch(set_status))
        .route("/team/{id}/comments", get(comments).post(add_comment))
        .with_state(state)
}

/// O `@Auth()` da classe no Nest: sessão, sem permissão especial.
fn sessao() -> Requirement {
    Requirement::none()
}

async fn members(
    State(service): State<TeamService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<TeamMemberResponse>>, ApiError> {
    require(&user, &sessao())?;

    let membros = service.members().await.map_err(|erro| team_error(&erro))?;

    Ok(ApiResponse::new(
        membros.iter().map(TeamMemberResponse::from).collect(),
    ))
}

async fn stats(
    State(service): State<TeamService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<TeamStatsResponse>, ApiError> {
    require(&user, &sessao())?;

    let contadores = service.stats().await.map_err(|erro| team_error(&erro))?;

    Ok(ApiResponse::new(TeamStatsResponse::from(&contadores)))
}

async fn comments(
    State(service): State<TeamService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Vec<PersonCommentResponse>>, ApiError> {
    require(&user, &sessao())?;

    let comentarios = service
        .comments(&id)
        .await
        .map_err(|erro| team_error(&erro))?;

    Ok(ApiResponse::new(
        comentarios
            .iter()
            .map(PersonCommentResponse::from)
            .collect(),
    ))
}

async fn add_comment(
    State(service): State<TeamService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<PersonCommentResponse>, ApiError> {
    require(&user, &sessao())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let comentario = service
        .add_comment(&id, &user.id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| team_error(&erro))?;

    Ok(Created::new(PersonCommentResponse::from(&comentario)))
}

async fn set_status(
    State(service): State<TeamService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<PresenceResponse>, ApiError> {
    require(&user, &sessao())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let status = service
        .set_status(&user.id, &corpo)
        .await
        .map_err(|erro| team_error(&erro))?;

    Ok(ApiResponse::new(PresenceResponse {
        id: user.id,
        status: status.as_str(),
    }))
}

/// A falha do módulo no status do Nest.
fn team_error(erro: &TeamError) -> ApiError {
    match erro {
        TeamError::Store(_motivo) => ApiError::unavailable("Banco de dados indisponível"),
        TeamError::NotFound(mensagem) => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, (*mensagem).to_owned())
        }
        TeamError::Invalid(mensagem) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, (*mensagem).to_owned())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
