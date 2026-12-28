//! Perfil da própria conta e troca de senha: o resto do `AuthService` do Nest.
//!
//! Trocar a senha derruba a sessão aberta (`refreshToken` zerado) e audita. O e-mail
//! de aviso do Nest não existe aqui ainda: depende do transporte de e-mail, que é
//! outra fatia. Está declarado no ADR 0009, não escondido.

use monitorboard_domain::{AuditEntry, CurrentSession, LoginHistoryEntry, UserProfile};

use crate::login::SessionService;
use crate::password;

/// Falha ao ler o perfil ou trocar a senha, com a mensagem do Nest.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ProfileError {
    /// A conta do token não existe mais.
    #[error("Usuário não encontrado")]
    NotFound,
    /// A senha atual não confere.
    #[error("Senha atual incorreta")]
    WrongPassword,
    /// A senha nova não passa na regra do `auth.schema.ts`.
    #[error("{0}")]
    WeakPassword(&'static str),
    /// A senha nova é a mesma da atual.
    #[error("Nova senha deve ser diferente da atual")]
    SamePassword,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<monitorboard_domain::UserStoreError> for ProfileError {
    fn from(error: monitorboard_domain::UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

impl SessionService {
    /// O perfil de quem chamou.
    ///
    /// # Errors
    ///
    /// Returns [`ProfileError::NotFound`] when the account is gone and
    /// [`ProfileError::Store`] when the database does not answer.
    pub async fn me(&self, user_id: &str) -> Result<UserProfile, ProfileError> {
        self.users
            .find_profile(user_id)
            .await?
            .ok_or(ProfileError::NotFound)
    }

    /// Sessão aberta e os últimos logins da conta.
    ///
    /// # Errors
    ///
    /// Returns [`ProfileError::NotFound`] when the account is gone and
    /// [`ProfileError::Store`] when the database does not answer.
    pub async fn sessions(
        &self,
        user_id: &str,
    ) -> Result<(CurrentSession, Vec<LoginHistoryEntry>), ProfileError> {
        self.users
            .find_sessions(user_id)
            .await?
            .ok_or(ProfileError::NotFound)
    }

    /// Revoga a sessão aberta: zera o refresh e audita o logout coletivo.
    ///
    /// # Errors
    ///
    /// Returns [`ProfileError::Store`] when the database does not answer.
    pub async fn revoke_all_sessions(
        &self,
        user_id: &str,
        ip: Option<&str>,
    ) -> Result<(), ProfileError> {
        self.users.end_session(user_id).await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(user_id.to_owned()),
                action: "logout",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: Some(serde_json::json!({ "revokeAll": true })),
            })
            .await?;

        Ok(())
    }

    /// Troca a senha de quem chamou, derrubando a sessão aberta.
    ///
    /// # Errors
    ///
    /// Returns [`ProfileError`] for a wrong current password, a weak new one, a gone
    /// account or an unavailable database.
    pub async fn change_password(
        &self,
        user_id: &str,
        current: &str,
        new: &str,
        ip: Option<&str>,
    ) -> Result<(), ProfileError> {
        let account = self
            .users
            .find_by_id(user_id)
            .await?
            .ok_or(ProfileError::NotFound)?;

        if !password::verify(current.to_owned(), account.password_hash.clone()).await {
            return Err(ProfileError::WrongPassword);
        }

        if current == new {
            return Err(ProfileError::SamePassword);
        }

        strong_password(new)?;

        let hash = password::hash(new.to_owned(), password::PASSWORD_COST)
            .await
            .map_err(|error| ProfileError::Store(error.to_string()))?;

        self.users.set_password(user_id, &hash).await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(user_id.to_owned()),
                action: "password_change",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: None,
            })
            .await?;

        Ok(())
    }
}

/// A regra do `strongPassword` do `auth.schema.ts`, com o mesmo texto.
fn strong_password(senha: &str) -> Result<(), ProfileError> {
    if senha.len() < 8 {
        return Err(ProfileError::WeakPassword("Minimo 8 caracteres"));
    }
    if senha.len() > 128 {
        return Err(ProfileError::WeakPassword("Maximo 128 caracteres"));
    }
    if senha.contains(char::is_whitespace) {
        return Err(ProfileError::WeakPassword("Senha nao pode conter espacos"));
    }
    if !senha.chars().any(char::is_uppercase) {
        return Err(ProfileError::WeakPassword("Necessario letra maiuscula"));
    }
    if !senha.chars().any(char::is_lowercase) {
        return Err(ProfileError::WeakPassword("Necessario letra minuscula"));
    }
    if !senha.chars().any(|c| c.is_ascii_digit()) {
        return Err(ProfileError::WeakPassword("Necessario numero"));
    }
    if !senha.chars().any(|c| !c.is_alphanumeric()) {
        return Err(ProfileError::WeakPassword("Necessario caractere especial"));
    }

    Ok(())
}
