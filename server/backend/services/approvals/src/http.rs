//! As rotas da fila de aprovação.

use std::collections::HashMap;

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, Query, State};
use axum::routing::{get, patch};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{ApprovalListResponse, ApprovalResponse};
use crate::service::{ApprovalError, ApprovalService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct ApprovalsState {
    service: ApprovalService,
    authenticator: Authenticator,
}

impl ApprovalsState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: ApprovalService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<ApprovalsState> for Authenticator {
    fn from_ref(state: &ApprovalsState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<ApprovalsState> for ApprovalService {
    fn from_ref(state: &ApprovalsState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: ApprovalsState) -> Router {
    Router::new()
        .route("/approvals", get(list))
        .route("/approvals/{id}/decision", patch(decide))
        .with_state(state)
}

/// A permissão de ver e decidir a fila.
///
/// A matriz por módulo da #314 ainda não existe; até ela chegar, vê e decide quem
/// já decide pessoas e projetos (`manage:users`), e a matriz estreita isto depois.
/// Ver também exige a permissão: a fila mostra pedido de outras pessoas, e quem
/// não pode decidir não tem por que listar. O que não depende da matriz e já vale:
/// ninguém decide o próprio pedido.
fn decide_permite() -> Requirement {
    Requirement::permissions([Permission::ManageUsers])
}

async fn list(
    State(service): State<ApprovalService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<ApprovalListResponse>, ApiError> {
    // `mine=true` é a lista dos próprios pedidos: qualquer sessão vê a sua. A fila
    // inteira — pedido de outras pessoas — é de quem decide.
    let meus = filtro.get("mine").is_some_and(|valor| valor == "true");

    if meus {
        require(&user, &Requirement::none())?;
    } else {
        require(&user, &decide_permite())?;
    }

    let filtro: Vec<(String, String)> = filtro.into_iter().collect();
    let pedidos = service
        .list(&filtro, &user.id)
        .await
        .map_err(|erro| approval_error(&erro))?;

    Ok(ApiResponse::new(ApprovalListResponse {
        items: pedidos.iter().map(ApprovalResponse::from).collect(),
    }))
}

async fn decide(
    State(service): State<ApprovalService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<ApprovalResponse>, ApiError> {
    require(&user, &decide_permite())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let pedido = service
        .decide(&id, &user.id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| approval_error(&erro))?;

    Ok(ApiResponse::new(ApprovalResponse::from(&pedido)))
}

/// A falha do módulo no status que o contrato espera.
fn approval_error(erro: &ApprovalError) -> ApiError {
    match erro {
        ApprovalError::Store(_motivo) => ApiError::unavailable("Banco de dados indisponível"),
        ApprovalError::NotFound(mensagem) => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, (*mensagem).to_owned())
        }
        ApprovalError::Conflict(mensagem) => {
            ApiError::new(axum::http::StatusCode::CONFLICT, (*mensagem).to_owned())
        }
        ApprovalError::Forbidden(mensagem) => ApiError::forbidden((*mensagem).to_owned()),
        ApprovalError::Invalid(mensagem) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, (*mensagem).to_owned())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
