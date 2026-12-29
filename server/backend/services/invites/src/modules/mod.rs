//! Uma pasta por feature: hoje só os convites.

pub mod invites;

use axum::http::StatusCode;
use monitorboard_http::error::ApiError;

/// Corpo que não passou na validação, com o texto que o cliente lê.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CorpoInvalido {
    motivo: &'static str,
}

impl CorpoInvalido {
    /// Um corpo recusado com o motivo do schema.
    #[must_use]
    pub fn novo(motivo: &'static str) -> Self {
        Self { motivo }
    }

    /// Texto que o cliente lê.
    #[must_use]
    pub const fn message(&self) -> &'static str {
        self.motivo
    }

    /// A resposta do `400`, no envelope de erro da API.
    #[must_use]
    pub fn into_api(self) -> ApiError {
        ApiError::new(StatusCode::BAD_REQUEST, self.motivo)
    }
}
