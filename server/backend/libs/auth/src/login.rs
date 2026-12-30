//! Login, refresh e logout: o `AuthService` do Nest, com as mesmas decisões.
//!
//! A ordem das checagens é a da produção: senha primeiro (e a falha já conta
//! tentativa), depois o estado da conta, depois o bloqueio por tentativas. Conta
//! `deleted` responde igual a senha errada, de propósito: o cliente não descobre
//! que a conta existiu.

use std::sync::Arc;

use monitorboard_domain::{Account, AccountStatus, AuditEntry, User, UserRepository};
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use crate::password;
use crate::refresh::RefreshTokens;
use crate::token::AccessTokens;
use secrecy::SecretString;

/// Tentativas seguidas antes do bloqueio, como no `AuthService`.
pub const MAX_FAILED_ATTEMPTS: i32 = 10;

/// Quanto tempo o bloqueio dura.
pub const LOCKOUT_MINUTES: i64 = 15;

/// Validade do token temporário de 2FA.
pub const TEMP_2FA_TTL: Duration = Duration::minutes(5);

/// Dias de validade do refresh gravado em `refreshTokenExp`.
pub const REFRESH_TOKEN_DAYS: i64 = 7;

/// Sessão aberta: os dois tokens e o usuário do app.
#[derive(Debug, Clone)]
pub struct Session {
    /// Token de acesso.
    pub access_token: String,
    /// Refresh token, que o cliente guarda para renovar.
    pub refresh_token: String,
    /// Conta autenticada.
    pub user: User,
    /// O login veio de um IP diferente do último: a rota avisa por e-mail.
    pub new_ip: bool,
}

/// Resultado do login.
#[derive(Debug, Clone)]
pub enum LoginOutcome {
    /// Sessão aberta, em caixa própria para o enum ficar pequeno.
    Session(Box<Session>),
    /// A conta exige segundo fator: o cliente manda este token na etapa seguinte.
    TwoFactor(Box<TwoFactor>),
}

/// O token temporário de 2FA, em caixa própria para o enum não carregar o tamanho dele.
#[derive(Debug, Clone)]
pub struct TwoFactor {
    /// Token temporário de 2FA.
    pub temp_token: String,
}

/// Falha no login, com a mensagem que o Nest responde.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum LoginError {
    /// E-mail inexistente, senha errada ou conta removida.
    #[error("Email ou senha incorretos")]
    InvalidCredentials,
    /// Conta suspensa: não entra nem com a senha certa.
    #[error("Conta suspensa. Entre em contato com o administrador.")]
    Suspended,
    /// Bloqueio por excesso de tentativas.
    #[error("Conta bloqueada por excesso de tentativas. Tente novamente em {0} minutos.")]
    Locked(i64),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

/// Falha ao renovar ou encerrar a sessão.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum RefreshError {
    /// O token não é um refresh válido deste emissor.
    #[error("Sessão inválida ou expirada")]
    Invalid,
    /// O usuário não tem sessão aberta.
    #[error("Sessão inválida")]
    NoSession,
    /// O token não bate com o hash gravado: sessão derrubada.
    #[error("Sessão inválida. Faça login novamente.")]
    Stolen,
    /// O refresh passou da validade gravada.
    #[error("Sessão expirada. Faça login novamente.")]
    Expired,
    /// A conta foi suspensa depois do login: não renova.
    #[error("Conta suspensa. Entre em contato com o administrador.")]
    Suspended,
    /// A conta foi removida depois do login: não renova e não conta o motivo.
    #[error("Sessão inválida. Faça login novamente.")]
    Deleted,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<monitorboard_domain::UserStoreError> for LoginError {
    fn from(error: monitorboard_domain::UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

impl From<monitorboard_domain::UserStoreError> for RefreshError {
    fn from(error: monitorboard_domain::UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

/// Falha ao listar ou encerrar a sessão de um dispositivo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum DeviceError {
    /// A sessão não existe ou não é desta conta.
    #[error("Sessão não encontrada")]
    NotFound,
    /// A sessão que fez a requisição: o caminho é o logout.
    #[error("Não é possível encerrar a sessão atual")]
    Current,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<monitorboard_domain::UserStoreError> for DeviceError {
    fn from(error: monitorboard_domain::UserStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

/// Regras de sessão, sobre as portas do domínio.
pub struct SessionService {
    pub(crate) users: Arc<dyn UserRepository>,
    pub(crate) tokens: Arc<AccessTokens>,
    pub(crate) refresh: Arc<RefreshTokens>,
    /// A porta da redefinição de senha, ligada pela composição do processo.
    pub(crate) reset: Option<Arc<dyn monitorboard_domain::PasswordResetRepository>>,
    /// A chave que cifra o segredo TOTP no banco, ligada pela composição do processo.
    pub(crate) totp_key: Option<Arc<crate::secrets::TotpKey>>,
    /// A tabela de sessões por dispositivo, quando o processo a tem.
    pub(crate) devices: Option<Arc<dyn monitorboard_domain::SessionRepository>>,
}

impl SessionService {
    /// Junta o repositório de contas e os dois assinadores.
    #[must_use]
    pub fn new(
        users: Arc<dyn UserRepository>,
        tokens: Arc<AccessTokens>,
        refresh: Arc<RefreshTokens>,
    ) -> Self {
        Self {
            users,
            tokens,
            refresh,
            reset: None,
            totp_key: None,
            devices: None,
        }
    }

    /// Liga a tabela de sessões por dispositivo.
    #[must_use]
    pub fn with_devices(
        mut self,
        devices: Arc<dyn monitorboard_domain::SessionRepository>,
    ) -> Self {
        self.devices = Some(devices);
        self
    }

    /// Liga a chave que cifra o segredo TOTP no banco.
    #[must_use]
    pub fn with_totp_key(mut self, chave: Arc<crate::secrets::TotpKey>) -> Self {
        self.totp_key = Some(chave);
        self
    }

    /// Liga a porta da redefinição de senha.
    ///
    /// Sem ela as duas rotas de redefinição respondem 503: o processo não tem onde
    /// gravar o token, e é melhor dizer isso do que aceitar o pedido em vão.
    #[must_use]
    pub fn with_password_reset(
        mut self,
        reset: Arc<dyn monitorboard_domain::PasswordResetRepository>,
    ) -> Self {
        self.reset = Some(reset);
        self
    }

    /// Autentica e abre a sessão, ou pede o segundo fator.
    ///
    /// # Errors
    ///
    /// Returns [`LoginError`] with the message the Nest answers for the same case.
    pub async fn login(
        &self,
        email: &str,
        password: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<LoginOutcome, LoginError> {
        let email = email.trim().to_lowercase();
        let Some(account) = self.users.find_by_email(&email).await? else {
            // Sem conta, o tempo de resposta é o de uma conferência real.
            password::verify_dummy(SecretString::from(password.to_owned())).await;
            self.users
                .audit(AuditEntry {
                    user_id: None,
                    action: "login",
                    resource: "auth",
                    resource_id: None,
                    ip: ip.map(str::to_owned),
                    metadata: Some(serde_json::json!({
                        "failed": true,
                        "reason": "invalid_credentials",
                        "email": email,
                    })),
                })
                .await?;

            return Err(LoginError::InvalidCredentials);
        };

        let senha_ok = password::verify(
            SecretString::from(password.to_owned()),
            account.password_hash.clone(),
        )
        .await;
        if !senha_ok || account.user.account_status == AccountStatus::Deleted {
            self.registrar_falha(&account, &email, ip, now).await?;
            return Err(LoginError::InvalidCredentials);
        }

        if account.user.account_status == AccountStatus::Suspended {
            return Err(LoginError::Suspended);
        }

        if bloqueado(&account, now) {
            return Err(LoginError::Locked(LOCKOUT_MINUTES));
        }

        self.users.reset_failed_attempts(&account.user.id).await?;

        // Hash antigo (bcrypt) é trocado por Argon2id aqui, com a senha em mãos. Se a
        // troca falhar, o login segue: o hash antigo continua valendo na próxima vez.
        if password::needs_rehash(&account.password_hash)
            && let Ok(novo) = password::hash_password(SecretString::from(password.to_owned())).await
        {
            let _ = self.users.set_password(&account.user.id, &novo).await;
        }

        if account.two_factor_enabled {
            let temp_token = self
                .tokens
                .sign_temporary(&account.user.id, TEMP_2FA_TTL, now)
                .map_err(|error| LoginError::Store(error.to_string()))?;

            return Ok(LoginOutcome::TwoFactor(Box::new(TwoFactor { temp_token })));
        }

        // O id da sessão vai no `jti` dos dois tokens: é por ele que o refresh acha a
        // linha e que o `GET /auth/sessions` marca a sessão atual.
        let session_id = Uuid::now_v7().to_string();

        let access_token = self
            .tokens
            .sign_with_session(
                &account.user.id,
                &account.user.email,
                account.user.role.as_str(),
                &session_id,
                now,
            )
            .map_err(|error| LoginError::Store(error.to_string()))?;

        let refresh_token = self
            .refresh
            .sign(&account.user.id, &session_id, now)
            .map_err(|error| LoginError::Store(error.to_string()))?;

        let refresh_hash = password::hash(
            SecretString::from(refresh_token.clone()),
            password::REFRESH_COST,
        )
        .await
        .map_err(|error| LoginError::Store(error.to_string()))?;

        // A coluna única continua sendo escrita: o Nest ainda lê `User.refreshToken`.
        // O retorno é o IP anterior: só quem troca o IP avisa de acesso novo.
        let ip_anterior = self
            .users
            .record_login(
                &account.user.id,
                &refresh_hash,
                now + Duration::days(REFRESH_TOKEN_DAYS),
                ip,
            )
            .await?;

        let new_ip = ip.is_some_and(|atual| ip_anterior.as_deref() != Some(atual));

        self.abrir_sessao_do_dispositivo(&account.user.id, session_id, &refresh_hash, ip, now)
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

        Ok(LoginOutcome::Session(Box::new(Session {
            access_token,
            refresh_token,
            user: account.user,
            new_ip,
        })))
    }

    /// Renova o token de acesso a partir do refresh.
    ///
    /// # Errors
    ///
    /// Returns [`RefreshError`] with the message the Nest answers for the same case.
    pub async fn refresh(&self, token: &str, now: OffsetDateTime) -> Result<String, RefreshError> {
        let claims = self
            .refresh
            .verify(token, now)
            .map_err(|_error| RefreshError::Invalid)?;

        let Some(account) = self.users.find_by_id(&claims.sub).await? else {
            return Err(RefreshError::NoSession);
        };

        // Conta suspensa ou removida não renova. O acesso já era recusado na leitura do
        // token (`session.rs`), mas o refresh continuava entregando token novo e mantendo
        // a sessão viva: aqui a sessão morre junto com a recusa.
        match account.user.account_status {
            AccountStatus::Suspended => {
                self.encerrar_sessoes(&account.user.id).await?;

                return Err(RefreshError::Suspended);
            }
            AccountStatus::Deleted => {
                self.encerrar_sessoes(&account.user.id).await?;

                return Err(RefreshError::Deleted);
            }
            AccountStatus::Active | AccountStatus::Pending => {}
        }

        // A sessão do dispositivo, quando ela existe: token do Rust. Token emitido pelo
        // Nest não tem linha aqui, e cai na coluna única logo abaixo.
        if let (Some(devices), Some(session_id)) = (self.devices.as_ref(), claims.jti.as_deref())
            && let Some(sessao) = devices.find(session_id).await?
            && password::verify(
                SecretString::from(token.to_owned()),
                sessao.refresh_token_hash.clone(),
            )
            .await
        {
            if now > sessao.expires_at {
                return Err(RefreshError::Expired);
            }

            devices.touch(session_id, now).await?;

            return self
                .tokens
                .sign_with_session(
                    &account.user.id,
                    &account.user.email,
                    account.user.role.as_str(),
                    session_id,
                    now,
                )
                .map_err(|error| RefreshError::Store(error.to_string()));
        }

        let Some(gravado) = account.refresh_token.clone() else {
            return Err(RefreshError::NoSession);
        };

        if !password::verify(SecretString::from(token.to_owned()), gravado).await {
            self.users.clear_refresh_token(&account.user.id).await?;
            return Err(RefreshError::Stolen);
        }

        if let Some(expira) = account.refresh_token_exp
            && now > expira
        {
            return Err(RefreshError::Expired);
        }

        self.tokens
            .sign(
                &account.user.id,
                &account.user.email,
                account.user.role.as_str(),
                now,
            )
            .map_err(|error| RefreshError::Store(error.to_string()))
    }

    /// Fecha a sessão da coluna única e todas as de dispositivo da conta.
    ///
    /// # Errors
    ///
    /// Returns [`RefreshError::Store`] when the database does not answer.
    async fn encerrar_sessoes(&self, user_id: &str) -> Result<(), RefreshError> {
        self.users.clear_refresh_token(user_id).await?;

        if let Some(devices) = self.devices.as_ref() {
            for sessao in devices.list(user_id).await? {
                devices.close(&sessao.id).await?;
            }
        }

        Ok(())
    }

    /// As sessões abertas da conta, da mais recente para a mais antiga.
    ///
    /// Sem a tabela ligada a lista é vazia: não há dispositivo para mostrar.
    ///
    /// # Errors
    ///
    /// Returns [`DeviceError::Store`] when the database does not answer.
    pub async fn list_sessions(
        &self,
        user_id: &str,
    ) -> Result<Vec<monitorboard_domain::DeviceSession>, DeviceError> {
        let Some(devices) = self.devices.as_ref() else {
            return Ok(Vec::new());
        };

        Ok(devices.list(user_id).await?)
    }

    /// Encerra a sessão de um dispositivo da conta.
    ///
    /// A sessão atual não se encerra por aqui: o cliente ficaria sem token e sem troca
    /// de refresh, e o caminho certo nesse caso é o logout.
    ///
    /// # Errors
    ///
    /// Returns [`DeviceError::NotFound`] for a session that is not this account's,
    /// [`DeviceError::Current`] for the session that made the request and
    /// [`DeviceError::Store`] when the database does not answer.
    pub async fn close_device(
        &self,
        user_id: &str,
        session_id: &str,
        current: Option<&str>,
        ip: Option<&str>,
    ) -> Result<(), DeviceError> {
        let Some(devices) = self.devices.as_ref() else {
            return Err(DeviceError::NotFound);
        };

        let abertas = devices.list(user_id).await?;
        let Some(sessao) = abertas.iter().find(|linha| linha.id == session_id) else {
            return Err(DeviceError::NotFound);
        };

        if current == Some(session_id) {
            return Err(DeviceError::Current);
        }

        devices.close(session_id).await?;

        // A coluna única guarda o hash do último login. Se era esta a sessão, ela sai
        // junto: senão o refresh cairia no caminho da coluna e a sessão encerrada
        // continuaria valendo.
        if let Some(account) = self.users.find_by_id(user_id).await?
            && account.refresh_token.as_deref() == Some(sessao.refresh_token_hash.as_str())
        {
            self.users.clear_refresh_token(user_id).await?;
        }

        self.users
            .audit(AuditEntry {
                user_id: Some(user_id.to_owned()),
                action: "logout",
                resource: "auth",
                resource_id: Some(session_id.to_owned()),
                ip: ip.map(str::to_owned),
                metadata: Some(serde_json::json!({ "device": true })),
            })
            .await?;

        Ok(())
    }

    /// Encerra a sessão: zera o refresh, marca offline e audita.
    ///
    /// # Errors
    ///
    /// Returns [`RefreshError::Store`] when the database does not answer.
    pub async fn logout(&self, user_id: &str, ip: Option<&str>) -> Result<(), RefreshError> {
        self.users.end_session(user_id).await?;

        // Sem isto a linha do dispositivo continuaria valendo: o refresh acha a sessão
        // pelo `jti` antes de olhar a coluna, e o logout não teria encerrado nada.
        if let Some(devices) = self.devices.as_ref() {
            devices.close_others(user_id, "").await?;
        }
        self.users
            .audit(AuditEntry {
                user_id: Some(user_id.to_owned()),
                action: "logout",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: None,
            })
            .await?;

        Ok(())
    }

    /// Abre a linha da sessão do dispositivo, quando a tabela está ligada.
    async fn abrir_sessao_do_dispositivo(
        &self,
        user_id: &str,
        session_id: String,
        refresh_hash: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<(), LoginError> {
        let Some(devices) = self.devices.as_ref() else {
            return Ok(());
        };

        let sessao = monitorboard_domain::DeviceSession {
            id: session_id,
            refresh_token_hash: refresh_hash.to_owned(),
            expires_at: now + Duration::days(REFRESH_TOKEN_DAYS),
            ip: ip.map(str::to_owned),
            user_agent: None,
            last_used_at: None,
        };

        devices.open(user_id, &sessao).await?;

        Ok(())
    }

    /// Conta a tentativa que falhou e audita.
    async fn registrar_falha(
        &self,
        account: &Account,
        email: &str,
        ip: Option<&str>,
        now: OffsetDateTime,
    ) -> Result<(), LoginError> {
        self.users
            .record_failed_login(&account.user.id, now, ip, LOCKOUT_MINUTES)
            .await?;

        self.users
            .audit(AuditEntry {
                user_id: Some(account.user.id.clone()),
                action: "login",
                resource: "auth",
                resource_id: None,
                ip: ip.map(str::to_owned),
                metadata: Some(serde_json::json!({
                    "email": email,
                    "failed": true,
                    "reason": "invalid_credentials",
                    "attempt": account.failed_login_count + 1,
                })),
            })
            .await?;

        Ok(())
    }
}

/// O bloqueio vale enquanto a marca estiver no futuro e as tentativas passarem do limite.
fn bloqueado(account: &Account, now: OffsetDateTime) -> bool {
    if account.failed_login_count < MAX_FAILED_ATTEMPTS {
        return false;
    }

    account
        .failed_login_reset_at
        .is_some_and(|limite| now < limite)
}
