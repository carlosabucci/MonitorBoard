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
    /// Emissor que aparece no `otpauth` do 2FA.
    pub totp_issuer: String,
    /// Transporte que entrega o código de verificação e as boas-vindas.
    pub mail: Option<Arc<dyn monitorboard_domain::MailTransport>>,
    /// `COMPANY_INVITE_CODE`, quando o ambiente define.
    pub master_invite: Option<String>,
    /// Base do link que vai no e-mail de redefinição.
    frontend_url: Option<String>,
    /// As peças que o `SessionService` guarda, para poder ser remontado com a porta
    /// de redefinição ligada.
    users: Arc<dyn monitorboard_domain::UserRepository>,
    tokens: Arc<AccessTokens>,
    refresh: Arc<RefreshTokens>,
    /// A porta da redefinição, quando o processo a tem.
    reset: Option<Arc<dyn monitorboard_domain::PasswordResetRepository>>,
    /// A chave do segredo TOTP, quando o processo a tem.
    totp_key: Option<Arc<monitorboard_auth::secrets::TotpKey>>,
    /// A tabela de sessões por dispositivo, quando o processo a tem.
    devices: Option<Arc<dyn monitorboard_domain::SessionRepository>>,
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
            Arc::clone(&refresh),
        ));
        let authenticator = Authenticator::new(Arc::clone(&tokens), Arc::clone(&users));

        Self {
            sessions,
            authenticator,
            totp_issuer: monitorboard_auth::totp::DEFAULT_ISSUER.to_owned(),
            mail: None,
            master_invite: None,
            frontend_url: None,
            users,
            tokens,
            refresh,
            reset: None,
            totp_key: None,
            devices: None,
        }
    }

    /// Remonta o serviço de sessão com todas as peças já ligadas.
    ///
    /// Cada `with_*` guarda a peça e chama isto: remontar do zero a cada opção
    /// apagaria as anteriores, que foi como a porta da redefinição sumiu uma vez.
    fn remontar(&mut self) {
        let mut sessions = SessionService::new(
            Arc::clone(&self.users),
            Arc::clone(&self.tokens),
            Arc::clone(&self.refresh),
        );

        if let Some(reset) = self.reset.as_ref() {
            sessions = sessions.with_password_reset(Arc::clone(reset));
        }

        if let Some(chave) = self.totp_key.as_ref() {
            sessions = sessions.with_totp_key(Arc::clone(chave));
        }

        if let Some(devices) = self.devices.as_ref() {
            sessions = sessions.with_devices(Arc::clone(devices));
        }

        self.sessions = Arc::new(sessions);
    }

    /// Liga a porta da redefinição de senha, remontando o serviço de sessão.
    ///
    /// O `SessionService` é imutável atrás do `Arc`; guardar as peças aqui é o que
    /// permite ligar a porta depois de `new`, sem mudar a assinatura de quem monta.
    #[must_use]
    pub fn with_password_reset(
        mut self,
        reset: Arc<dyn monitorboard_domain::PasswordResetRepository>,
    ) -> Self {
        self.reset = Some(reset);
        self.remontar();
        self
    }

    /// Liga a tabela de sessões por dispositivo.
    #[must_use]
    pub fn with_devices(
        mut self,
        devices: Arc<dyn monitorboard_domain::SessionRepository>,
    ) -> Self {
        self.devices = Some(devices);
        self.remontar();
        self
    }

    /// Liga a chave que cifra o segredo TOTP no banco (`TOTP_ENC_KEY`).
    #[must_use]
    pub fn with_totp_key(mut self, chave: Arc<monitorboard_auth::secrets::TotpKey>) -> Self {
        self.totp_key = Some(chave);
        self.remontar();
        self
    }

    /// Define a base do link do e-mail de redefinição (`FRONTEND_URL`).
    #[must_use]
    pub fn with_frontend_url(mut self, url: String) -> Self {
        self.frontend_url = Some(url);
        self
    }

    /// Liga o transporte de e-mail, quando o ambiente tem um.
    #[must_use]
    pub fn with_mail(mut self, mail: Arc<dyn monitorboard_domain::MailTransport>) -> Self {
        self.mail = Some(mail);
        self
    }

    /// Define o convite do ambiente, que dispensa linha em `InviteCode`.
    #[must_use]
    pub fn with_master_invite(mut self, code: String) -> Self {
        self.master_invite = Some(code);
        self
    }

    /// Troca o emissor do 2FA, quando o ambiente define `TOTP_ISSUER`.
    #[must_use]
    pub fn with_totp_issuer(mut self, issuer: String) -> Self {
        self.totp_issuer = issuer;
        self
    }

    /// Estado que o router das rotas de sessão espera.
    #[must_use]
    pub fn state(&self) -> AuthState {
        let estado = AuthState::new(
            Arc::clone(&self.sessions),
            self.authenticator.clone(),
            self.totp_issuer.clone(),
        );

        let estado = match self.mail.as_ref() {
            Some(mail) => estado.with_mail(Arc::clone(mail)),
            None => estado,
        };

        let estado = match self.frontend_url.as_ref() {
            Some(url) => estado.with_frontend_url(url.clone()),
            None => estado,
        };

        match self.master_invite.as_ref() {
            Some(code) => estado.with_master_invite(code.clone()),
            None => estado,
        }
    }
}
