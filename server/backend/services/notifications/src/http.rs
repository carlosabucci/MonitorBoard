//! Rotas de notificações: a lista, a contagem e a marcação de lidas.

use axum::Router;
use axum::extract::{FromRef, Path, State};
use axum::routing::{get, patch};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{MarkedResponse, NotificationResponse, UnreadCountResponse};
use crate::service::{NotificationError, NotificationService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct NotificationsState {
    service: NotificationService,
    authenticator: Authenticator,
}

impl NotificationsState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: NotificationService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<NotificationsState> for Authenticator {
    fn from_ref(state: &NotificationsState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<NotificationsState> for NotificationService {
    fn from_ref(state: &NotificationsState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: NotificationsState) -> Router {
    Router::new()
        .route("/notifications", get(list))
        .route("/notifications/unread-count", get(unread_count))
        .route("/notifications/read-all", patch(mark_all_read))
        .route("/notifications/{id}/read", patch(mark_read))
        .with_state(state)
}

/// O `@Auth()` sem permissão do controller: qualquer sessão passa.
fn sessao() -> Requirement {
    Requirement::none()
}

async fn list(
    State(service): State<NotificationService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<NotificationResponse>>, ApiError> {
    require(&user, &sessao())?;

    let avisos = service
        .list(&user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| notifications_error(&erro))?;

    Ok(ApiResponse::new(
        avisos.iter().map(NotificationResponse::from).collect(),
    ))
}

async fn unread_count(
    State(service): State<NotificationService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<UnreadCountResponse>, ApiError> {
    require(&user, &sessao())?;

    let count = service
        .unread_count(&user.id)
        .await
        .map_err(|erro| notifications_error(&erro))?;

    Ok(ApiResponse::new(UnreadCountResponse { count }))
}

async fn mark_read(
    State(service): State<NotificationService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<MarkedResponse>, ApiError> {
    require(&user, &sessao())?;

    let count = service
        .mark_read(&id, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| notifications_error(&erro))?;

    Ok(ApiResponse::new(MarkedResponse { count }))
}

async fn mark_all_read(
    State(service): State<NotificationService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &sessao())?;

    service
        .mark_all_read(&user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| notifications_error(&erro))?;

    Ok(ApiResponse::new(
        serde_json::json!({ "message": "Todas as notificações marcadas como lidas" }),
    ))
}

/// Falha do módulo virando resposta: 503 para banco.
fn notifications_error(error: &NotificationError) -> ApiError {
    match error {
        NotificationError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
    }
}
