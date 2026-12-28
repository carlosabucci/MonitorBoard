//! O serviço, como o processo o monta: regras de sessão mais o autenticador.

use std::sync::Arc;

use monitorboard_auth::{AccessTokens, Authenticator, RefreshTokens, SessionService};

use crate::http::AuthState;

/// Tudo o que as rotas de sessão usam, montado a partir da configuração.
pub struct AuthService {
    /// Regras de login, refresh e logout.
    pub sessions: Arc<SessionService>,
    /// Quem lê o token nas rotas autenticadas.
    pub authenticator: Authenticator,
}

impl AuthService {
    /// Monta o serviço a partir das chaves e do repositório de contas.
    #[must_use]
    pub fn new(
        users: Arc<dyn monitorboard_domain::UserRepository>,
        tokens: Arc<AccessTokens>,
        refresh: Arc<RefreshTokens>,
    ) -> Self {
        let sessions = Arc::new(SessionService::new(
            Arc::clone(&users),
            Arc::clone(&tokens),
            refresh,
        ));
        let authenticator = Authenticator::new(tokens, users);

        Self {
            sessions,
            authenticator,
        }
    }

    /// Estado que o router das rotas de sessão espera.
    #[must_use]
    pub fn state(&self) -> AuthState {
        AuthState::new(Arc::clone(&self.sessions), self.authenticator.clone())
    }
}
