//! Rotas de cargo: a lista, as permissões de um cargo e a checagem de uma permissão.
//!
//! A lista é `@Public()` no Nest — é dela que a tela de cargos monta os nomes antes de
//! haver sessão. As outras duas exigem sessão, e é por isso que o serviço monta dois
//! routers: sem banco e sem segredo não há autenticador para montar as duas.

use axum::Router;
use axum::extract::{FromRef, Path};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::RoleName;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use serde::Serialize;

use crate::dto::{PermissionCheckResponse, RolePermissionsResponse, RoleResponse};
use crate::service::{check, permissions_of};

/// O estado das rotas com sessão: só quem lê o token.
#[derive(Clone)]
pub struct RolesState {
    authenticator: Authenticator,
}

impl RolesState {
    /// Junta o autenticador.
    #[must_use]
    pub fn new(authenticator: Authenticator) -> Self {
        Self { authenticator }
    }
}

impl FromRef<RolesState> for Authenticator {
    fn from_ref(state: &RolesState) -> Self {
        state.authenticator.clone()
    }
}

/// A lista de cargos, que não precisa de sessão.
pub fn router_publico() -> Router {
    Router::new().route("/roles", get(list))
}

/// As três rotas do módulo, prontas para serem aninhadas em `/api/v1`.
pub fn router(state: RolesState) -> Router {
    Router::new()
        .route("/roles", get(list))
        .route("/roles/{role}/permissions", get(permissions))
        .route("/roles/{role}/check/{permission}", get(check_permission))
        .with_state(state)
}

async fn list() -> ApiResponse<Vec<RoleResponse>> {
    ApiResponse::new(RoleName::ALL.into_iter().map(RoleResponse::of).collect())
}

/// O detalhe de um cargo: o registro, ou `{}` quando o nome não existe.
#[derive(Debug, Serialize)]
#[serde(untagged)]
enum RoleDetail {
    /// O cargo encontrado.
    Encontrado(Box<RolePermissionsResponse>),
    /// Nome fora da lista: o interceptor devolve `{}`.
    Ausente(Ausente),
}

/// O objeto vazio que o interceptor do Nest devolve no lugar do `null`.
#[derive(Debug, Serialize)]
struct Ausente {}

async fn permissions(
    CurrentUser(user): CurrentUser,
    Path(role): Path<String>,
) -> Result<ApiResponse<RoleDetail>, ApiError> {
    require(&user, &Requirement::none())?;

    Ok(ApiResponse::new(match RoleName::from_db(&role) {
        Some(cargo) => RoleDetail::Encontrado(Box::new(RolePermissionsResponse {
            role_name: role,
            label: cargo.label(),
            color: cargo.color(),
            permissions: permissions_of(cargo),
        })),
        None => RoleDetail::Ausente(Ausente {}),
    }))
}

async fn check_permission(
    CurrentUser(user): CurrentUser,
    Path((role, permission)): Path<(String, String)>,
) -> Result<ApiResponse<PermissionCheckResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    Ok(ApiResponse::new(PermissionCheckResponse {
        allowed: check(&role, &permission),
        role_name: role,
        permission,
    }))
}
