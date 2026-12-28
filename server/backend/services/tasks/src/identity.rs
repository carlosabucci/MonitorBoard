//! Quem está pedindo a rota.
//!
//! Até a #20 (JWT), o binário de release não sabe autenticar: a rota responde
//! `401` com a mensagem do contrato. Com a feature `contract-test` ligada, a
//! identidade vem dos cabeçalhos `x-user-id` e `x-role`, que é como o teste de
//! contrato dirige a autorização por cargo. A feature não entra no build de
//! release, então o caminho por cabeçalho não existe lá.

use axum::http::{HeaderMap, StatusCode};
use monitorboard_domain::Actor;
use monitorboard_http::error::ApiError;

use crate::TASKS_PATH;

/// Identity of the request.
///
/// # Errors
///
/// Returns `401` when the request carries no identity, which is every request
/// until the JWT guard of #20 lands.
#[cfg(feature = "contract-test")]
pub fn actor(headers: &HeaderMap) -> Result<Actor, ApiError> {
    let read = |name: &str| {
        headers
            .get(name)
            .and_then(|value| value.to_str().ok())
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_owned)
    };

    match (read("x-user-id"), read("x-role")) {
        (Some(id), Some(role)) => Ok(Actor::new(id, role)),
        _ => Err(unauthorized()),
    }
}

/// Identity of the request.
///
/// # Errors
///
/// Always `401`: this build has no authenticator. The header path only exists
/// with the `contract-test` feature.
#[cfg(not(feature = "contract-test"))]
pub fn actor(_headers: &HeaderMap) -> Result<Actor, ApiError> {
    Err(unauthorized())
}

/// `401` in the wording the `JwtAuthGuard` uses today.
fn unauthorized() -> ApiError {
    ApiError::new(
        StatusCode::UNAUTHORIZED,
        "Unauthorized",
        "Não autorizado",
        TASKS_PATH,
    )
}
