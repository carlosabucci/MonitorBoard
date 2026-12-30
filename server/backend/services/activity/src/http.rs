//! Rota de atividade: o feed recente.

use axum::Router;
use axum::extract::{FromRef, Query, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use serde::Deserialize;
use time::OffsetDateTime;

use crate::dto::ActivityResponse;
use crate::service::{ActivityError, ActivityService, limite};

/// A query da rota.
#[derive(Debug, Deserialize)]
pub struct Filtro {
    /// Quantas linhas.
    limit: Option<String>,
}

/// O estado da rota: as regras e quem lê o token.
#[derive(Clone)]
pub struct ActivityState {
    service: ActivityService,
    authenticator: Authenticator,
}

impl ActivityState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: ActivityService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<ActivityState> for Authenticator {
    fn from_ref(state: &ActivityState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<ActivityState> for ActivityService {
    fn from_ref(state: &ActivityState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: ActivityState) -> Router {
    Router::new()
        .route("/activity", get(list))
        .with_state(state)
}

async fn list(
    State(service): State<ActivityService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<Filtro>,
) -> Result<ApiResponse<Vec<ActivityResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let limit = limite(filtro.limit.as_deref()).map_err(|erro| activity_error(&erro))?;

    let linhas = service
        .list(limit, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| activity_error(&erro))?;

    Ok(ApiResponse::new(
        linhas
            .iter()
            .map(ActivityResponse::from)
            .collect::<Vec<_>>(),
    ))
}

/// Falha do módulo virando resposta: 400 para o limite, 503 para banco.
fn activity_error(error: &ActivityError) -> ApiError {
    match error {
        ActivityError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        ActivityError::InvalidLimit => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}
