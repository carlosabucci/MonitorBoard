//! Extractor de sessão e checagem de permissão na borda.
//!
//! O token vai no `Authorization: Bearer`. O extractor confere o token, carrega a
//! conta e recusa suspensa ou removida — as mesmas três respostas de 401 que o
//! `JwtStrategy` do Nest dá. A permissão da rota fica em [`require`], com as
//! mensagens do `RolesGuard`.

use axum::extract::{FromRef, FromRequestParts};
use axum::http::request::Parts;
use monitorboard_auth::{AuthError, Authenticator, Denial, Requirement};
use monitorboard_domain::User;
use time::OffsetDateTime;

use crate::error::ApiError;

/// Quem chamou: a conta autenticada pela requisição.
#[derive(Debug, Clone)]
pub struct CurrentUser(pub User);

impl<S> FromRequestParts<S> for CurrentUser
where
    S: Send + Sync,
    Authenticator: FromRef<S>,
{
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let token = bearer(&parts.headers).ok_or_else(|| ApiError::unauthorized("Unauthorized"))?;
        let authenticator = Authenticator::from_ref(state);

        let user = authenticator
            .authenticate(token, OffsetDateTime::now_utc())
            .await
            .map_err(refusal)?;

        Ok(Self(user))
    }
}

/// Quem chamou, com o id da sessão que assinou o token.
///
/// O `jti` do token de acesso é o id da linha em `Session`: é ele que diz qual
/// dispositivo é o atual na lista de sessões.
#[derive(Debug, Clone)]
pub struct CurrentSession {
    /// A conta autenticada.
    pub user: User,
    /// Id da sessão, quando o token tem um.
    pub session_id: Option<String>,
}

impl<S> FromRequestParts<S> for CurrentSession
where
    S: Send + Sync,
    Authenticator: FromRef<S>,
{
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let token = bearer(&parts.headers).ok_or_else(|| ApiError::unauthorized("Unauthorized"))?;
        let authenticator = Authenticator::from_ref(state);

        let (user, session_id) = authenticator
            .authenticate_with_session(token, OffsetDateTime::now_utc())
            .await
            .map_err(refusal)?;

        Ok(Self { user, session_id })
    }
}

/// Confere a exigência da rota para quem chamou.
///
/// # Errors
///
/// Returns a 403 [`ApiError`] carrying the message the guard would answer.
pub fn require(user: &User, requirement: &Requirement) -> Result<(), ApiError> {
    monitorboard_auth::check(user, requirement)
        .map_err(|denial: Denial| ApiError::forbidden(denial.message()))
}

/// Falha de sessão virando resposta: 401 para o cliente, 503 quando o banco não respondeu.
fn refusal(error: AuthError) -> ApiError {
    match error {
        AuthError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        // O token temporário de 2FA tem mensagem própria no contrato: quem chega aqui
        // com ele está usando a prova da primeira etapa como sessão.
        AuthError::Token(monitorboard_auth::TokenError::Temporary2fa) => {
            ApiError::unauthorized(monitorboard_auth::TokenError::Temporary2fa.to_string())
        }
        other => ApiError::unauthorized(other.to_string()),
    }
}

/// O token do cabeçalho, sem o prefixo `Bearer `.
fn bearer(headers: &axum::http::HeaderMap) -> Option<&str> {
    let raw = headers
        .get(axum::http::header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .trim();

    let (scheme, token) = raw.split_once(' ')?;
    if !scheme.eq_ignore_ascii_case("bearer") {
        return None;
    }

    let token = token.trim();
    (!token.is_empty()).then_some(token)
}
