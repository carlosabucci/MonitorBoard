//! Do token ao usuário: confere o token **e** o estado da conta, como o `JwtStrategy`.
//!
//! Conta `pending` passa: o Nest só recusa `suspended` e `deleted` na estratégia, e o
//! cargo `pending` é barrado depois, na decisão de permissão. Manter isso é paridade
//! com a produção, não uma escolha nova.

use std::sync::Arc;

use monitorboard_domain::{AccountStatus, User, UserRepository, UserStoreError};
use time::OffsetDateTime;

use crate::token::{AccessTokens, TokenError};

/// Falha ao autenticar uma requisição.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AuthError {
    /// Token ausente, malformado, expirado ou de outro emissor: o cliente relê como 401.
    #[error("Unauthorized")]
    Token(TokenError),
    /// O `sub` do token não existe mais no banco.
    #[error("Usuário não encontrado")]
    UserNotFound,
    /// A conta está suspensa.
    #[error("Conta suspensa")]
    Suspended,
    /// A conta foi removida.
    #[error("Conta removida")]
    Deleted,
    /// O banco não respondeu: não é problema do token, é indisponibilidade.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<UserStoreError> for AuthError {
    fn from(error: UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

/// Autentica a requisição: token válido, conta existente e utilizável.
#[derive(Clone)]
pub struct Authenticator {
    tokens: Arc<AccessTokens>,
    users: Arc<dyn UserRepository>,
}

impl Authenticator {
    /// Junta o assinador de token ao repositório de contas.
    #[must_use]
    pub fn new(tokens: Arc<AccessTokens>, users: Arc<dyn UserRepository>) -> Self {
        Self { tokens, users }
    }

    /// Assinador, para a rota de login usar o mesmo segredo.
    #[must_use]
    pub fn tokens(&self) -> &Arc<AccessTokens> {
        &self.tokens
    }

    /// Confere o token e devolve o usuário, recusando conta suspensa ou removida.
    ///
    /// # Errors
    ///
    /// Returns [`AuthError::Token`] for an unusable token, [`AuthError::UserNotFound`]
    /// when the `sub` is gone, [`AuthError::Suspended`]/[`AuthError::Deleted`] for a
    /// blocked account and [`AuthError::Store`] when the database does not answer.
    pub async fn authenticate(&self, token: &str, now: OffsetDateTime) -> Result<User, AuthError> {
        Ok(self.authenticate_with_session(token, now).await?.0)
    }

    /// Como [`Authenticator::authenticate`], e devolve também o id da sessão do token.
    ///
    /// O `jti` do token de acesso é o id da linha em `Session`; é o que o
    /// `GET /auth/sessions` usa para marcar a sessão atual.
    ///
    /// # Errors
    ///
    /// The same refusals as [`Authenticator::authenticate`].
    pub async fn authenticate_with_session(
        &self,
        token: &str,
        now: OffsetDateTime,
    ) -> Result<(User, Option<String>), AuthError> {
        let claims = self.tokens.verify(token, now).map_err(AuthError::Token)?;

        let account = self
            .users
            .find_by_id(&claims.sub)
            .await?
            .ok_or(AuthError::UserNotFound)?;

        match account.user.account_status {
            AccountStatus::Suspended => Err(AuthError::Suspended),
            AccountStatus::Deleted => Err(AuthError::Deleted),
            AccountStatus::Active | AccountStatus::Pending => Ok((account.user, claims.jti)),
        }
    }
}
