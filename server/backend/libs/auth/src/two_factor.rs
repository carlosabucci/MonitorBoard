//! Segundo fator: setup, ativação, desativação e a verificação depois do login.
//!
//! É o `setup2FA`/`enable2FA`/`disable2FA`/`verify2FA` do `AuthService`, com as mesmas
//! mensagens. O segredo fica em `User.twoFactorSecret` e só existe enquanto o 2FA
//! está configurado; desativar apaga o segredo, como no Nest.

use monitorboard_domain::AuditEntry;
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use crate::login::{Session, SessionService, TEMP_2FA_TTL};
use crate::password;
use crate::token::TokenError;
use crate::totp::{DEFAULT_ISSUER, Totp, TotpError};
use secrecy::SecretString;

/// Falha nas rotas de 2FA, com a mensagem que o Nest responde.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TwoFactorError {
    /// A conta do token não existe mais.
    #[error("Usuário não encontrado")]
    NotFound,
    /// O 2FA já está ligado.
    #[error("2FA já está ativo")]
    AlreadyEnabled,
    /// Nenhum setup em andamento: falta chamar `/2fa/setup`.
    #[error("Inicie o setup do 2FA primeiro")]
    NotStarted,
    /// A conta não tem 2FA ligado.
    #[error("2FA não está ativo")]
    NotEnabled,
    /// A conta não tem segredo gravado.
    #[error("2FA não configurado")]
    NotConfigured,
    /// Código errado na ativação.
    #[error("Código inválido")]
    InvalidCode,
    /// Código errado na desativação ou na verificação.
    #[error("Código 2FA inválido")]
    InvalidTwoFactorCode,
    /// O token temporário do login parcial não vale.
    #[error("Token 2FA inválido ou expirado")]
    InvalidTempToken,
    /// O token é de outro tipo: um token de acesso na rota do segundo fator.
    #[error("Token inválido para este endpoint")]
    WrongEndpoint,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
    /// Falta a chave de criptografia do segredo TOTP.
    ///
    /// Sem chave o serviço não grava o segredo: guardar em texto claro daria o
    /// segundo fator inteiro a quem lesse o banco. É falha fechada de propósito.
    #[error("2FA indisponível: chave de criptografia ausente")]
    MissingKey,
}

impl From<monitorboard_domain::UserStoreError> for TwoFactorError {
    fn from(error: monitorboard_domain::UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

impl From<TotpError> for TwoFactorError {
    fn from(error: TotpError) -> Self {
        Self::Store(error.to_string())
    }
}

/// O que o setup devolve: o segredo em base32 e o QR pronto para o app.
#[derive(Debug, Clone)]
pub struct TwoFactorSetup {
    /// Segredo em base32, para digitar à mão se o QR não funcionar.
    pub secret: String,
    /// QR do `otpauth`, como data URL.
    pub qr_code: String,
}

impl SessionService {
    /// Abre o segredo guardado, cifrado ou no formato antigo em texto claro.
    ///
    /// `None` quando está cifrado e não abre com a chave atual: quem chama responde
    /// como segredo indisponível, sem dizer se a chave está errada ou o valor quebrou.
    fn abrir_segredo(&self, guardado: &str) -> Option<String> {
        // Sem chave não se abre nada: conferir o código contra um segredo em texto
        // claro deixaria o segundo fator valendo a partir do banco, que é o que a
        // gravação fechada evita. Quem chama responde como segredo indisponível.
        self.totp_key.as_ref()?.decrypt(guardado)
    }

    /// Devolve o segredo como ele vai para o banco: sempre cifrado.
    ///
    /// Sem chave o serviço **recusa** gravar: um segredo TOTP em texto claro no
    /// banco vale tanto quanto o segundo fator inteiro, então a falta da
    /// `TOTP_ENC_KEY` fecha o 2FA em vez de abrir.
    fn guardar_segredo(&self, claro: &str) -> Result<String, TwoFactorError> {
        let Some(chave) = self.totp_key.as_ref() else {
            tracing::error!("TOTP_ENC_KEY ausente: gravação do segredo TOTP recusada");

            return Err(TwoFactorError::MissingKey);
        };

        chave
            .encrypt(claro)
            .map_err(|_error| TwoFactorError::Store("TOTP_ENC_KEY".to_owned()))
    }

    /// Gera um segredo novo e devolve o QR, sem ligar o 2FA ainda.
    ///
    /// # Errors
    ///
    /// Returns [`TwoFactorError`] when the account is gone, the 2FA is already on or the
    /// database does not answer.
    pub async fn setup_two_factor(
        &self,
        user_id: &str,
        issuer: &str,
    ) -> Result<TwoFactorSetup, TwoFactorError> {
        let account = self
            .users
            .find_by_id(user_id)
            .await?
            .ok_or(TwoFactorError::NotFound)?;

        if account.two_factor_enabled {
            return Err(TwoFactorError::AlreadyEnabled);
        }

        let emissor = if issuer.trim().is_empty() {
            DEFAULT_ISSUER
        } else {
            issuer
        };

        let (secret, totp) = Totp::generate(emissor, &account.user.email)?;
        let qr_code = totp.qr_data_url()?;

        let guardado = self.guardar_segredo(&secret)?;
        self.users
            .set_two_factor(user_id, Some(&guardado), false)
            .await?;

        Ok(TwoFactorSetup { secret, qr_code })
    }

    /// Confere o código do setup e liga o 2FA.
    ///
    /// # Errors
    ///
    /// Returns [`TwoFactorError`] for a missing setup, an already-enabled account, a wrong
    /// code or an unavailable database.
    pub async fn enable_two_factor(
        &self,
        user_id: &str,
        code: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<(), TwoFactorError> {
        let account = self
            .users
            .find_by_id(user_id)
            .await?
            .ok_or(TwoFactorError::NotFound)?;

        let Some(secret) = account
            .two_factor_secret
            .as_deref()
            .and_then(|guardado| self.abrir_segredo(guardado))
        else {
            return Err(TwoFactorError::NotStarted);
        };

        if account.two_factor_enabled {
            return Err(TwoFactorError::AlreadyEnabled);
        }

        let totp = Totp::from_secret(&secret, DEFAULT_ISSUER, &account.user.email)?;
        if !totp.verify(code, unix(now)) {
            return Err(TwoFactorError::InvalidCode);
        }

        let guardado = self.guardar_segredo(&secret)?;
        self.users
            .set_two_factor(user_id, Some(&guardado), true)
            .await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(user_id.to_owned()),
                action: "totp_enable",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: None,
            })
            .await?;

        Ok(())
    }

    /// Confere o código e desliga o 2FA, apagando o segredo.
    ///
    /// # Errors
    ///
    /// Returns [`TwoFactorError`] for an account without 2FA, a wrong code or an
    /// unavailable database.
    pub async fn disable_two_factor(
        &self,
        user_id: &str,
        code: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<(), TwoFactorError> {
        let account = self
            .users
            .find_by_id(user_id)
            .await?
            .ok_or(TwoFactorError::NotFound)?;

        if !account.two_factor_enabled {
            return Err(TwoFactorError::NotEnabled);
        }

        let Some(secret) = account
            .two_factor_secret
            .as_deref()
            .and_then(|guardado| self.abrir_segredo(guardado))
        else {
            return Err(TwoFactorError::NotConfigured);
        };

        let totp = Totp::from_secret(&secret, DEFAULT_ISSUER, &account.user.email)?;
        if !totp.verify(code, unix(now)) {
            return Err(TwoFactorError::InvalidTwoFactorCode);
        }

        self.users.set_two_factor(user_id, None, false).await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(user_id.to_owned()),
                action: "totp_disable",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: None,
            })
            .await?;

        Ok(())
    }

    /// Segunda etapa do login: confere o código do token temporário e abre a sessão.
    ///
    /// # Errors
    ///
    /// Returns [`TwoFactorError`] for an unusable temp token, a wrong code or an
    /// unavailable database.
    pub async fn verify_two_factor(
        &self,
        temp_token: &str,
        code: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<Session, TwoFactorError> {
        let claims =
            self.tokens
                .verify_temporary(temp_token, now)
                .map_err(|error| match error {
                    TokenError::NotTwoFactor => TwoFactorError::WrongEndpoint,
                    _ => TwoFactorError::InvalidTempToken,
                })?;

        let account = self
            .users
            .find_by_id(&claims.sub)
            .await?
            .ok_or(TwoFactorError::NotFound)?;

        let Some(secret) = account
            .two_factor_secret
            .as_deref()
            .and_then(|guardado| self.abrir_segredo(guardado))
        else {
            return Err(TwoFactorError::NotConfigured);
        };

        let totp = Totp::from_secret(&secret, DEFAULT_ISSUER, &account.user.email)?;
        if !totp.verify(code, unix(now)) {
            self.users
                .audit(AuditEntry {
                    user_id: Some(account.user.id.clone()),
                    action: "login",
                    resource: "auth",
                    resource_id: None,
                    ip: ip.map(str::to_owned),
                    metadata: Some(serde_json::json!({
                        "failed": true,
                        "reason": "2fa_invalid",
                    })),
                })
                .await?;

            return Err(TwoFactorError::InvalidTwoFactorCode);
        }

        let access_token = self
            .tokens
            .sign(
                &account.user.id,
                &account.user.email,
                account.user.role.as_str(),
                now,
            )
            .map_err(|error| TwoFactorError::Store(error.to_string()))?;

        let refresh_token = self
            .refresh
            .sign(&account.user.id, &Uuid::now_v7().to_string(), now)
            .map_err(|error| TwoFactorError::Store(error.to_string()))?;

        let refresh_hash = password::hash(
            SecretString::from(refresh_token.clone()),
            password::REFRESH_COST,
        )
        .await
        .map_err(|error| TwoFactorError::Store(error.to_string()))?;

        let new_ip = ip.is_some_and(|atual| account.last_login_ip.as_deref() != Some(atual));

        self.users
            .record_login(
                &account.user.id,
                &refresh_hash,
                now + Duration::days(crate::login::REFRESH_TOKEN_DAYS),
                ip,
            )
            .await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(account.user.id.clone()),
                action: "login",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: None,
            })
            .await?;

        Ok(Session {
            access_token,
            refresh_token,
            user: account.user,
            new_ip,
        })
    }

    /// Validade do token temporário de 2FA, para a rota documentar a janela.
    #[must_use]
    pub const fn temp_token_ttl() -> Duration {
        TEMP_2FA_TTL
    }
}

/// Segundos desde a época, do jeito que o TOTP espera.
fn unix(now: OffsetDateTime) -> u64 {
    u64::try_from(now.unix_timestamp()).unwrap_or(0)
}
