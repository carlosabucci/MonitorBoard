//! Rotas de auditoria: a trilha paginada e o resumo da semana.

use axum::Router;
use axum::extract::{FromRef, Query, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::{AuditQuery, Permission};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::Paginated;
use serde::Deserialize;
use time::OffsetDateTime;

use crate::dto::{AuditResponse, AuditSummaryResponse};
use crate::service::{AuditError, AuditService, pagina};

/// A query da lista.
#[derive(Debug, Deserialize)]
pub struct Filtro {
    /// Página.
    page: Option<String>,
    /// Tamanho da página.
    limit: Option<String>,
    /// Só as linhas desta conta.
    #[serde(rename = "userId")]
    user_id: Option<String>,
    /// Só as linhas desta ação.
    action: Option<String>,
}

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct AuditState {
    service: AuditService,
    authenticator: Authenticator,
}

impl AuditState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: AuditService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<AuditState> for Authenticator {
    fn from_ref(state: &AuditState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<AuditState> for AuditService {
    fn from_ref(state: &AuditState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: AuditState) -> Router {
    Router::new()
        .route("/audit", get(list))
        .route("/audit/summary", get(summary))
        .with_state(state)
}

/// O `@Auth('view:audit_logs')` do controller: vale para as duas rotas.
fn ver_trilha() -> Requirement {
    Requirement::permissions([Permission::ViewAuditLogs])
}

async fn list(
    State(service): State<AuditService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<Filtro>,
) -> Result<ApiResponse<Paginated<AuditResponse>>, ApiError> {
    require(&user, &ver_trilha())?;

    let pagina = pagina(filtro.page.as_deref(), filtro.limit.as_deref())
        .map_err(|erro| audit_error(&erro))?;
    let query = AuditQuery {
        user_id: filtro.user_id,
        action: filtro.action,
    };

    let (linhas, total) = service
        .list(&query, pagina)
        .await
        .map_err(|erro| audit_error(&erro))?;

    Ok(ApiResponse::new(Paginated::new(
        linhas.iter().map(AuditResponse::from).collect(),
        pagina,
        total,
    )))
}

async fn summary(
    State(service): State<AuditService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<AuditSummaryResponse>, ApiError> {
    require(&user, &ver_trilha())?;

    let resumo = service
        .summary(OffsetDateTime::now_utc())
        .await
        .map_err(|erro| audit_error(&erro))?;

    Ok(ApiResponse::new(AuditSummaryResponse::from(resumo)))
}

/// Falha do módulo virando resposta: 400 para a página, 503 para banco.
fn audit_error(error: &AuditError) -> ApiError {
    match error {
        AuditError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        AuditError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}
