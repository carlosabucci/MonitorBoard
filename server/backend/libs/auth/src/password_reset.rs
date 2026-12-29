//! Redefinição de senha por e-mail: o pedido do link e a troca da senha.
//!
//! O Nest guarda um uuid e um vencimento na própria linha da conta e manda o link
//! por e-mail. Aqui é igual: o token vale uma hora, o pedido grava a auditoria com
//! `phase: request` e a troca grava `phase: reset`, e a senha nova passa pela mesma
//! regra do `strongPassword`. O envio do e-mail fica na borda, como no registro.

use monitorboard_domain::{AuditEntry, PasswordResetRepository};
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use crate::login::SessionService;
use crate::password;
use secrecy::SecretString;

/// Quanto tempo o link vale: a mesma hora do `RESET_TOKEN_TTL_MS` do Nest.
pub const RESET_TOKEN_TTL: Duration = Duration::hours(1);

/// O que o fluxo devolve para a borda mandar por e-mail.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResetMail {
    /// Destinatário.
    pub email: String,
    /// Nome exibido no corpo.
    pub name: String,
    /// Token em claro. Vazio na troca de senha, onde já não há link a enviar.
    pub token: String,
}

/// Falha do fluxo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ResetError {
    /// Token que não existe ou já venceu.
    #[error("Token inválido ou expirado")]
    InvalidToken,
    /// A senha nova não passa na regra do `strongPassword`.
    #[error("{0}")]
    WeakPassword(&'static str),
    /// O processo subiu sem a porta de redefinição.
    #[error("redefinicao de senha nao configurada")]
    NotConfigured,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<monitorboard_domain::UserStoreError> for ResetError {
    fn from(error: monitorboard_domain::UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

impl SessionService {
    /// Pede o link: grava o token e a auditoria, e devolve o que vai por e-mail.
    ///
    /// E-mail sem conta devolve `None`: a rota responde a mesma mensagem genérica
    /// nos dois casos, e não há o que gravar.
    ///
    /// # Errors
    ///
    /// Devolve [`ResetError::NotConfigured`] quando a porta não foi ligada e
    /// [`ResetError::Store`] quando o banco não responde.
    pub async fn request_password_reset(
        &self,
        email: &str,
        now: OffsetDateTime,
        ip: Option<&str>,
    ) -> Result<Option<ResetMail>, ResetError> {
        let email = email.trim().to_lowercase();
        let Some(account) = self.users.find_by_email(&email).await? else {
            return Ok(None);
        };

        let repo = self.reset_repo()?;
        let token = Uuid::new_v4().to_string();

        repo.start(&account.user.id, &token, now + RESET_TOKEN_TTL)
            .await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(account.user.id.clone()),
                action: "password_change",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: Some(serde_json::json!({ "phase": "request" })),
            })
            .await?;

        Ok(Some(ResetMail {
            email: account.user.email,
            name: account.user.name,
            token,
        }))
    }

    /// Troca a senha com o token do link.
    ///
    /// # Errors
    ///
    /// Devolve [`ResetError::WeakPassword`] para senha fora da regra,
    /// [`ResetError::InvalidToken`] para token desconhecido ou vencido e
    /// [`ResetError::Store`] quando o banco não responde.
    pub async fn reset_password(
        &self,
        token: &str,
        new_password: &str,
        now: OffsetDateTime,
        ip: Option<&str>,
    ) -> Result<ResetMail, ResetError> {
        password::strong_password(new_password).map_err(ResetError::WeakPassword)?;

        let repo = self.reset_repo()?;
        let account = repo
            .find_by_token(token, now)
            .await?
            .ok_or(ResetError::InvalidToken)?;

        let hash = password::hash_password(SecretString::from(new_password.to_owned()))
            .await
            .map_err(|error| ResetError::Store(error.to_string()))?;

        repo.reset_password(&account.user.id, &hash).await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(account.user.id.clone()),
                action: "password_change",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: Some(serde_json::json!({ "phase": "reset" })),
            })
            .await?;

        Ok(ResetMail {
            email: account.user.email,
            name: account.user.name,
            token: String::new(),
        })
    }

    /// A porta de redefinição, quando o processo a ligou.
    fn reset_repo(&self) -> Result<&std::sync::Arc<dyn PasswordResetRepository>, ResetError> {
        self.reset.as_ref().ok_or(ResetError::NotConfigured)
    }
}
