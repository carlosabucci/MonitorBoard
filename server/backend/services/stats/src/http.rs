//! A rota das estatísticas.

use axum::Router;
use axum::extract::{FromRef, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;

use crate::dto::DashboardResponse;
use crate::service::{StatsError, StatsService};

/// O estado da rota: as regras e quem lê o token.
#[derive(Clone)]
pub struct StatsState {
    service: StatsService,
    authenticator: Authenticator,
}

impl StatsState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: StatsService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<StatsState> for Authenticator {
    fn from_ref(state: &StatsState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<StatsState> for StatsService {
    fn from_ref(state: &StatsState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: StatsState) -> Router {
    Router::new()
        .route("/stats", get(dashboard))
        .with_state(state)
}

async fn dashboard(
    State(service): State<StatsService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<DashboardResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let painel = service
        .dashboard(&user.id)
        .await
        .map_err(|erro| stats_error(&erro))?;

    Ok(ApiResponse::new(DashboardResponse::from(&painel)))
}

/// A falha do módulo no status do Nest.
fn stats_error(erro: &StatsError) -> ApiError {
    match erro {
        StatsError::Store(_motivo) => ApiError::unavailable("Banco de dados indisponível"),
    }
}
