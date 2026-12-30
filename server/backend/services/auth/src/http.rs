//! Routes of the session service. No business rule lives in this file.

use std::sync::Arc;

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, State};
use axum::http::HeaderMap;
use axum::routing::{delete, get, patch, post};
use monitorboard_auth::{
    Authenticator, DeviceError, LoginError, LoginOutcome, ProfileError, RefreshError,
    RegistrationError, ResetError, SessionService, TwoFactorError,
};
use monitorboard_domain::MailTransport;
use monitorboard_http::auth::{CurrentSession, CurrentUser};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use monitorboard_http::ratelimit::{self, Limite, RateLimiter};
use secrecy::ExposeSecret;
use serde_json::{Value, json};
use time::OffsetDateTime;

use crate::dto::{
    AccessTokenResponse, ChangePasswordRequest, ForgotPasswordRequest, LoginRequest, MeResponse,
    MessageResponse, RefreshRequest, RegisterRequest, RegisterResponse, ResetPasswordRequest,
    SessionDeviceResponse, VerifyCodeRequest, VerifyRegisterRequest,
};
use crate::modules::registration;

/// Limites que o `auth.controller.ts` declara em `@Throttle`, rota por rota.
const LIMITE_REGISTRO: Limite = Limite {
    rota: "register",
    tentativas: 5,
    janela: std::time::Duration::from_mins(15),
};
const LIMITE_VERIFICACAO: Limite = Limite {
    rota: "register/verify",
    tentativas: 10,
    janela: std::time::Duration::from_mins(10),
};
const LIMITE_LOGIN: Limite = Limite {
    rota: "login",
    tentativas: 10,
    janela: std::time::Duration::from_mins(15),
};
const LIMITE_REFRESH: Limite = Limite {
    rota: "refresh",
    tentativas: 20,
    janela: std::time::Duration::from_mins(1),
};
const LIMITE_2FA: Limite = Limite {
    rota: "2fa/verify",
    tentativas: 5,
    janela: std::time::Duration::from_mins(5),
};
const LIMITE_ESQUECI: Limite = Limite {
    rota: "forgot-password",
    tentativas: 3,
    janela: std::time::Duration::from_mins(15),
};
const LIMITE_REDEFINIR: Limite = Limite {
    rota: "reset-password",
    tentativas: 5,
    janela: std::time::Duration::from_mins(15),
};

/// Para onde o link do e-mail aponta quando o ambiente não diz outra coisa.
const FRONTEND_PADRAO: &str = "http://localhost:5173";
use crate::modules::session::{self, CorpoInvalido};

/// Estado das rotas de sessão: as regras e quem sabe ler o token.
#[derive(Clone)]
pub struct AuthState {
    sessions: Arc<SessionService>,
    authenticator: Authenticator,
    totp_issuer: String,
    mail: Option<Arc<dyn MailTransport>>,
    frontend_url: String,
    master_invite: Option<String>,
    limites: Arc<RateLimiter>,
}

impl AuthState {
    /// Junta as regras de sessão e o autenticador das outras rotas.
    #[must_use]
    pub fn new(
        sessions: Arc<SessionService>,
        authenticator: Authenticator,
        totp_issuer: String,
    ) -> Self {
        Self {
            sessions,
            authenticator,
            totp_issuer,
            mail: None,
            frontend_url: FRONTEND_PADRAO.to_owned(),
            master_invite: None,
            limites: Arc::new(RateLimiter::new()),
        }
    }

    /// Liga o transporte de e-mail: sem ele o código não sai, e o registro não fecha.
    #[must_use]
    pub fn with_mail(mut self, mail: Arc<dyn MailTransport>) -> Self {
        self.mail = Some(mail);
        self
    }

    /// Define a base do link que vai no e-mail de redefinição.
    #[must_use]
    pub fn with_frontend_url(mut self, url: String) -> Self {
        self.frontend_url = url;
        self
    }

    /// Define o `COMPANY_INVITE_CODE`: o convite do ambiente que dispensa linha no banco.
    #[must_use]
    pub fn with_master_invite(mut self, code: String) -> Self {
        self.master_invite = Some(code);
        self
    }
}

impl FromRef<AuthState> for Authenticator {
    fn from_ref(state: &AuthState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<AuthState> for String {
    fn from_ref(state: &AuthState) -> Self {
        state.totp_issuer.clone()
    }
}

impl FromRef<AuthState> for Arc<SessionService> {
    fn from_ref(state: &AuthState) -> Self {
        Arc::clone(&state.sessions)
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: AuthState) -> Router {
    Router::new()
        .route("/auth/register", post(register))
        .route("/auth/register/verify", post(verify_register))
        .route("/auth/login", post(login))
        .route("/auth/refresh", post(refresh))
        .route("/auth/logout", post(logout))
        .route("/auth/me", get(me))
        .route("/auth/change-password", patch(change_password))
        .route("/auth/forgot-password", post(forgot_password))
        .route("/auth/reset-password", post(reset_password))
        .route("/auth/sessions", get(list_sessions))
        .route("/auth/sessions/all", delete(revoke_all_sessions))
        .route("/auth/sessions/{id}", delete(revoke_session))
        .route("/auth/2fa/setup", post(setup_two_factor))
        .route("/auth/2fa/enable", post(enable_two_factor))
        .route("/auth/2fa/disable", post(disable_two_factor))
        .route("/auth/2fa/verify", post(verify_two_factor))
        .with_state(state)
}

async fn login(
    State(state): State<AuthState>,
    headers: HeaderMap,
    corpo: Result<Json<LoginRequest>, JsonRejection>,
) -> Result<ApiResponse<Value>, ApiError> {
    let pedido = session::login_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);

    ratelimit::checar(state.limites.as_ref(), &LIMITE_LOGIN, ip.as_deref())?;

    let agora = OffsetDateTime::now_utc();

    match state
        .sessions
        .login(
            &pedido.email,
            pedido.password.expose_secret(),
            ip.as_deref(),
            agora,
        )
        .await
    {
        Ok(LoginOutcome::Session(sessao)) => {
            if sessao.new_ip {
                // Fora do caminho da resposta, como o `sendLoginAlert` do Nest: o envio
                // do aviso não atrasa a entrega dos tokens nem falha o login.
                let estado = state.clone();
                let usuario = sessao.user.clone();
                let endereco = ip.clone();
                let cabecalhos = headers.clone();

                tokio::spawn(async move {
                    avisar_acesso_novo(&estado, &usuario, endereco.as_deref(), &cabecalhos, agora)
                        .await;
                });
            }

            Ok(ApiResponse::new(json!({
                "accessToken": sessao.access_token,
                "refreshToken": sessao.refresh_token,
                "user": {
                    "id": sessao.user.id,
                    "name": sessao.user.name,
                    "email": sessao.user.email,
                    "initials": sessao.user.initials,
                    "dept": sessao.user.dept,
                    "roleName": sessao.user.role.as_str(),
                    "avatarGradient": sessao.user.avatar_gradient,
                    "avatarUrl": sessao.user.avatar_url,
                },
            })))
        }
        Ok(LoginOutcome::TwoFactor(dois_fatores)) => Ok(ApiResponse::new(json!({
            "requires2FA": true,
            "tempToken": dois_fatores.temp_token,
        }))),
        Err(erro) => Err(login_error(&erro)),
    }
}

async fn refresh(
    State(state): State<AuthState>,
    headers: HeaderMap,
    corpo: Result<Json<RefreshRequest>, JsonRejection>,
) -> Result<ApiResponse<AccessTokenResponse>, ApiError> {
    let pedido = session::refresh_request(corpo).map_err(CorpoInvalido::into_api)?;

    ratelimit::checar(
        state.limites.as_ref(),
        &LIMITE_REFRESH,
        ip(&headers).as_deref(),
    )?;

    let agora = OffsetDateTime::now_utc();

    let access_token = state
        .sessions
        .refresh(&pedido.refresh_token, agora)
        .await
        .map_err(|erro| refresh_error(&erro))?;

    Ok(ApiResponse::new(AccessTokenResponse { access_token }))
}

async fn logout(
    State(sessions): State<Arc<SessionService>>,
    CurrentUser(user): CurrentUser,
    headers: HeaderMap,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let ip = ip(&headers);

    sessions
        .logout(&user.id, ip.as_deref())
        .await
        .map_err(|erro| refresh_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse {
        message: "Logout realizado com sucesso".to_owned(),
    }))
}

async fn me(
    State(sessions): State<Arc<SessionService>>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<MeResponse>, ApiError> {
    let perfil = sessions
        .me(&user.id)
        .await
        .map_err(|erro| profile_error(&erro))?;

    Ok(ApiResponse::new(MeResponse {
        id: perfil.id,
        email: perfil.email,
        name: perfil.name,
        initials: perfil.initials,
        dept: perfil.dept,
        role_name: perfil.role.as_str().to_owned(),
        status: perfil.status,
        avatar_gradient: perfil.avatar_gradient,
        avatar_url: perfil.avatar_url,
        two_factor_enabled: perfil.two_factor_enabled,
        email_verified: perfil.email_verified,
        last_login_at: perfil.last_login_at.map(monitorboard_http::time::iso8601),
        created_at: perfil.created_at.map(monitorboard_http::time::iso8601),
    }))
}

async fn change_password(
    State(sessions): State<Arc<SessionService>>,
    CurrentUser(user): CurrentUser,
    headers: HeaderMap,
    corpo: Result<Json<ChangePasswordRequest>, JsonRejection>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let pedido = session::change_password_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);

    sessions
        .change_password(
            &user.id,
            pedido.current_password.expose_secret(),
            pedido.new_password.expose_secret(),
            ip.as_deref(),
        )
        .await
        .map_err(|erro| profile_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse {
        message: "Senha alterada com sucesso. Faça login novamente.".to_owned(),
    }))
}

async fn list_sessions(
    State(sessions): State<Arc<SessionService>>,
    atual: CurrentSession,
) -> Result<ApiResponse<Vec<SessionDeviceResponse>>, ApiError> {
    let abertas = sessions
        .list_sessions(&atual.user.id)
        .await
        .map_err(|erro| device_error(&erro))?;

    let lista = abertas
        .into_iter()
        .map(|sessao| SessionDeviceResponse {
            current: atual.session_id.as_deref() == Some(sessao.id.as_str()),
            browser: monitorboard_domain::browser_of(sessao.user_agent.as_deref()),
            os: monitorboard_domain::os_of(sessao.user_agent.as_deref()),
            ip: sessao.ip.unwrap_or_else(|| "Desconhecido".to_owned()),
            last_used: monitorboard_http::time::iso8601(
                sessao.last_used_at.unwrap_or(sessao.expires_at),
            ),
            user_agent: sessao.user_agent,
            id: sessao.id,
        })
        .collect();

    Ok(ApiResponse::new(lista))
}

async fn revoke_session(
    State(sessions): State<Arc<SessionService>>,
    Path(id): Path<String>,
    atual: CurrentSession,
    headers: HeaderMap,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let ip = ip(&headers);

    sessions
        .close_device(
            &atual.user.id,
            &id,
            atual.session_id.as_deref(),
            ip.as_deref(),
        )
        .await
        .map_err(|erro| device_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse {
        message: "Sessão encerrada".to_owned(),
    }))
}

async fn revoke_all_sessions(
    State(sessions): State<Arc<SessionService>>,
    CurrentUser(user): CurrentUser,
    headers: HeaderMap,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let ip = ip(&headers);

    sessions
        .revoke_all_sessions(&user.id, ip.as_deref())
        .await
        .map_err(|erro| profile_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse {
        message: "Todas as sessões foram revogadas".to_owned(),
    }))
}

async fn setup_two_factor(
    State(sessions): State<Arc<SessionService>>,
    State(issuer): State<String>,
    CurrentUser(user): CurrentUser,
) -> Result<(axum::http::StatusCode, ApiResponse<Value>), ApiError> {
    let setup = sessions
        .setup_two_factor(&user.id, &issuer)
        .await
        .map_err(|erro| two_factor_error(&erro))?;

    Ok((
        axum::http::StatusCode::CREATED,
        ApiResponse::new(json!({
            "secret": setup.secret,
            "qrCode": setup.qr_code,
        })),
    ))
}

async fn enable_two_factor(
    State(state): State<AuthState>,
    CurrentUser(user): CurrentUser,
    headers: HeaderMap,
    corpo: Result<Json<VerifyCodeRequest>, JsonRejection>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let pedido = session::verify_code_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);
    let agora = OffsetDateTime::now_utc();

    state
        .sessions
        .enable_two_factor(&user.id, &pedido.token, ip.as_deref(), agora)
        .await
        .map_err(|erro| two_factor_error(&erro))?;

    avisar_dois_fatores(&state, &user, ip.as_deref(), agora, true).await;

    Ok(ApiResponse::new(MessageResponse {
        message: "2FA ativado com sucesso".to_owned(),
    }))
}

/// Manda o aviso de acesso de um IP novo, como o `sendLoginAlert` do Nest.
async fn avisar_acesso_novo(
    state: &AuthState,
    user: &monitorboard_domain::User,
    ip: Option<&str>,
    headers: &HeaderMap,
    agora: OffsetDateTime,
) {
    let Some(mail) = state.mail.as_ref() else {
        return;
    };

    let quando = agora
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_error| agora.to_string());
    let endereco = ip.unwrap_or("não identificado");
    let dispositivo = headers
        .get(axum::http::header::USER_AGENT)
        .and_then(|valor| valor.to_str().ok())
        .unwrap_or("não informado");

    let (assunto, corpo) =
        monitorboard_mail::templates::login_alert(&user.name, endereco, dispositivo, &quando);

    if let Err(erro) = mail.send(&user.email, &assunto, &corpo).await {
        tracing::warn!(%erro, "falha ao enviar o aviso de acesso novo");
    }
}

/// Manda o aviso de 2FA ligado ou desligado, como o `send2FA*` do Nest.
async fn avisar_dois_fatores(
    state: &AuthState,
    user: &monitorboard_domain::User,
    ip: Option<&str>,
    agora: OffsetDateTime,
    ativado: bool,
) {
    let Some(mail) = state.mail.as_ref() else {
        return;
    };

    let quando = agora
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_else(|_error| agora.to_string());
    let endereco = ip.unwrap_or("não identificado");
    let (assunto, corpo) = if ativado {
        monitorboard_mail::templates::two_factor_enabled(&user.name, endereco, &quando)
    } else {
        monitorboard_mail::templates::two_factor_disabled(&user.name, endereco, &quando)
    };

    if let Err(erro) = mail.send(&user.email, &assunto, &corpo).await {
        tracing::warn!(%erro, "falha ao enviar o aviso de 2FA");
    }
}

async fn disable_two_factor(
    State(state): State<AuthState>,
    CurrentUser(user): CurrentUser,
    headers: HeaderMap,
    corpo: Result<Json<VerifyCodeRequest>, JsonRejection>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let pedido = session::verify_code_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);
    let agora = OffsetDateTime::now_utc();

    state
        .sessions
        .disable_two_factor(&user.id, &pedido.token, ip.as_deref(), agora)
        .await
        .map_err(|erro| two_factor_error(&erro))?;

    avisar_dois_fatores(&state, &user, ip.as_deref(), agora, false).await;

    Ok(ApiResponse::new(MessageResponse {
        message: "2FA desativado".to_owned(),
    }))
}

async fn verify_two_factor(
    State(state): State<AuthState>,
    headers: HeaderMap,
    corpo: Result<Json<VerifyCodeRequest>, JsonRejection>,
) -> Result<ApiResponse<Value>, ApiError> {
    let pedido = session::verify_code_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);
    let token = bearer(&headers).ok_or_else(|| ApiError::unauthorized("Token 2FA ausente"))?;

    ratelimit::checar(state.limites.as_ref(), &LIMITE_2FA, ip.as_deref())?;

    let sessao = state
        .sessions
        .verify_two_factor(
            token,
            &pedido.token,
            ip.as_deref(),
            OffsetDateTime::now_utc(),
        )
        .await
        .map_err(|erro| two_factor_error(&erro))?;

    Ok(ApiResponse::new(json!({
        "accessToken": sessao.access_token,
        "refreshToken": sessao.refresh_token,
        "user": {
            "id": sessao.user.id,
            "name": sessao.user.name,
            "email": sessao.user.email,
            "initials": sessao.user.initials,
            "dept": sessao.user.dept,
            "roleName": sessao.user.role.as_str(),
            "avatarGradient": sessao.user.avatar_gradient,
            "avatarUrl": sessao.user.avatar_url,
        },
    })))
}

/// Falha de 2FA virando resposta: 400 para estado, 401 para código, 503 para banco.
fn two_factor_error(error: &TwoFactorError) -> ApiError {
    match error {
        TwoFactorError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        // O motivo (configuração do servidor) fica no log, não na resposta.
        TwoFactorError::MissingKey => {
            // Vale para gravação e leitura: sem a chave nenhuma das duas acontece.
            tracing::error!("TOTP_ENC_KEY ausente: 2FA indisponível nesta instância");

            ApiError::unavailable("2FA indisponível")
        }
        // Chave rotacionada sem migração, ou linha antiga em texto claro: é
        // configuração do servidor, então a resposta é a mesma de chave ausente e
        // o motivo fica no log.
        TwoFactorError::UnreadableSecret => {
            // Três causas possíveis, todas de configuração/dado: linha antiga em
            // texto claro (não abre de propósito), chave trocada sem migração e
            // valor corrompido. A saída está no runbook §1.4.1: rodar `encrypt-totp`
            // ou pedir recadastro do segundo fator.
            tracing::error!(
                "segredo de 2FA não abre: linha antiga em texto claro, chave trocada sem \
                 encrypt-totp (runbook 1.4.1) ou valor corrompido"
            );

            ApiError::unavailable("2FA indisponível")
        }
        TwoFactorError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        TwoFactorError::InvalidTwoFactorCode
        | TwoFactorError::InvalidTempToken
        | TwoFactorError::WrongEndpoint => ApiError::unauthorized(error.to_string()),
        TwoFactorError::AlreadyEnabled
        | TwoFactorError::NotStarted
        | TwoFactorError::NotEnabled
        | TwoFactorError::NotConfigured
        | TwoFactorError::InvalidCode => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Token do cabeçalho, sem o prefixo `Bearer `.
fn bearer(headers: &HeaderMap) -> Option<&str> {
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

/// IP de quem chamou, do jeito que o `@IpAddress()` do Nest lê.
async fn register(
    State(state): State<AuthState>,
    headers: HeaderMap,
    corpo: Result<Json<RegisterRequest>, JsonRejection>,
) -> Result<Created<RegisterResponse>, ApiError> {
    let pedido = registration::register_request(corpo).map_err(CorpoInvalido::into_api)?;

    ratelimit::checar(
        state.limites.as_ref(),
        &LIMITE_REGISTRO,
        ip(&headers).as_deref(),
    )?;

    let agora = OffsetDateTime::now_utc();

    let pendente = state
        .sessions
        .register(
            &pedido.email,
            &pedido.name,
            pedido.password.expose_secret(),
            &pedido.invite_code,
            state.master_invite.as_deref(),
            agora,
        )
        .await
        .map_err(|erro| registration_error(&erro))?;

    // O código sai por e-mail; a falha do envio não desfaz o pedido, como no Nest.
    if let Some(mail) = state.mail.as_ref() {
        let (assunto, corpo) =
            monitorboard_mail::templates::verification_code(&pendente.name, &pendente.code);

        if let Err(erro) = mail.send(&pendente.email, &assunto, &corpo).await {
            tracing::error!(%erro, "falha ao enviar o codigo de verificacao");
        }
    }

    Ok(Created::new(RegisterResponse {
        message: "Código de verificação enviado para o seu email. Válido por 10 minutos."
            .to_owned(),
        pending_token: pendente.pending_token,
    }))
}

async fn verify_register(
    State(state): State<AuthState>,
    headers: HeaderMap,
    corpo: Result<Json<VerifyRegisterRequest>, JsonRejection>,
) -> Result<Created<MessageResponse>, ApiError> {
    let pedido = registration::verify_register_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);

    ratelimit::checar(state.limites.as_ref(), &LIMITE_VERIFICACAO, ip.as_deref())?;

    let agora = OffsetDateTime::now_utc();

    let conta = state
        .sessions
        .verify_registration(
            &pedido.pending_token,
            &pedido.code,
            state.master_invite.as_deref(),
            ip.as_deref(),
            agora,
        )
        .await
        .map_err(|erro| registration_error(&erro))?;

    if let Some(mail) = state.mail.as_ref() {
        let (assunto, corpo) = monitorboard_mail::templates::welcome(&conta.name);

        if let Err(erro) = mail.send(&conta.email, &assunto, &corpo).await {
            tracing::error!(%erro, "falha ao enviar as boas-vindas");
        }
    }

    Ok(Created::new(MessageResponse {
        message: "Conta criada com sucesso! Aguarde atribuição de cargo pelo administrador."
            .to_owned(),
    }))
}

async fn forgot_password(
    State(state): State<AuthState>,
    headers: HeaderMap,
    corpo: Result<Json<ForgotPasswordRequest>, JsonRejection>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let pedido = session::forgot_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);

    ratelimit::checar(state.limites.as_ref(), &LIMITE_ESQUECI, ip.as_deref())?;

    let agora = OffsetDateTime::now_utc();
    let pedido = state
        .sessions
        .request_password_reset(&pedido.email, agora, ip.as_deref())
        .await
        .map_err(|erro| reset_error(&erro))?;

    // Conta que não existe responde a mesma mensagem, e nada sai por e-mail.
    if let (Some(pedido), Some(mail)) = (pedido, state.mail.as_ref()) {
        let url = format!(
            "{}/reset-password?token={}",
            state.frontend_url, pedido.token
        );
        let (assunto, corpo) = monitorboard_mail::templates::password_reset(&pedido.name, &url);

        if let Err(erro) = mail.send(&pedido.email, &assunto, &corpo).await {
            tracing::warn!(%erro, "falha ao enviar o email de redefinicao");
        }
    }

    Ok(ApiResponse::new(MessageResponse {
        message: "Se o email existir, você receberá as instruções.".to_owned(),
    }))
}

async fn reset_password(
    State(state): State<AuthState>,
    headers: HeaderMap,
    corpo: Result<Json<ResetPasswordRequest>, JsonRejection>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let pedido = session::reset_request(corpo).map_err(CorpoInvalido::into_api)?;
    let ip = ip(&headers);

    ratelimit::checar(state.limites.as_ref(), &LIMITE_REDEFINIR, ip.as_deref())?;

    let agora = OffsetDateTime::now_utc();
    let feito = state
        .sessions
        .reset_password(
            pedido.token.trim(),
            pedido.new_password.expose_secret(),
            agora,
            ip.as_deref(),
        )
        .await
        .map_err(|erro| reset_error(&erro))?;

    if let Some(mail) = state.mail.as_ref() {
        let (assunto, corpo) =
            monitorboard_mail::templates::password_changed(&feito.name, "redefinição por e-mail");

        if let Err(erro) = mail.send(&feito.email, &assunto, &corpo).await {
            tracing::warn!(%erro, "falha ao enviar o aviso de senha alterada");
        }
    }

    Ok(ApiResponse::new(MessageResponse {
        message: "Senha redefinida com sucesso. Faça login.".to_owned(),
    }))
}

/// Falha da redefinição virando resposta: 400 para token e senha, 503 para banco.
fn reset_error(error: &ResetError) -> ApiError {
    match error {
        ResetError::InvalidToken | ResetError::WeakPassword(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
        ResetError::NotConfigured | ResetError::Store(_) => {
            ApiError::unavailable("Banco de dados indisponível")
        }
    }
}

fn ip(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-forwarded-for")
        .and_then(|valor| valor.to_str().ok())
        .and_then(|valor| valor.split(',').next())
        .map(|valor| valor.trim().to_owned())
        .filter(|valor| !valor.is_empty())
}

/// Falha de registro virando resposta: 400 para corpo e convite, 409 para e-mail, 503 para banco.
fn registration_error(error: &RegistrationError) -> ApiError {
    match error {
        RegistrationError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        RegistrationError::EmailTaken => {
            ApiError::new(axum::http::StatusCode::CONFLICT, error.to_string())
        }
        RegistrationError::InvalidInvite
        | RegistrationError::InviteUsed
        | RegistrationError::InviteRevoked
        | RegistrationError::InviteExpired
        | RegistrationError::WeakPassword(_)
        | RegistrationError::InvalidPendingToken
        | RegistrationError::WrongCode => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Falha de login virando resposta: 401 para credencial, 403 para conta, 503 para banco.
fn login_error(error: &LoginError) -> ApiError {
    match error {
        LoginError::InvalidCredentials => ApiError::unauthorized(error.to_string()),
        LoginError::Suspended | LoginError::Locked(_) => ApiError::forbidden(error.to_string()),
        LoginError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
    }
}

/// Falha de perfil virando resposta: 404 para conta sumida, 400 para senha, 503 para banco.
fn profile_error(error: &ProfileError) -> ApiError {
    match error {
        ProfileError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        ProfileError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        ProfileError::WrongPassword
        | ProfileError::WeakPassword(_)
        | ProfileError::SamePassword => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Traduz a falha de sessão por dispositivo para o status do contrato.
fn device_error(error: &DeviceError) -> ApiError {
    match error {
        DeviceError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, "Sessão não encontrada")
        }
        DeviceError::Current => ApiError::new(
            axum::http::StatusCode::BAD_REQUEST,
            "Não é possível encerrar a sessão atual",
        ),
        DeviceError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
    }
}

/// Falha de sessão virando resposta.
fn refresh_error(error: &RefreshError) -> ApiError {
    match error {
        RefreshError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        outro => ApiError::unauthorized(outro.to_string()),
    }
}

/// O corpo veio vazio ou com tipo errado: 400 com a mensagem do `ZodValidationPipe`.
impl CorpoInvalido {
    /// 400 com a mensagem da validação.
    #[must_use]
    pub fn into_api(self) -> ApiError {
        ApiError::new(axum::http::StatusCode::BAD_REQUEST, self.message())
    }
}
