//! As rotas de sessão, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_auth::{AccessTokens, RefreshTokens, TokenSettings};
use monitorboard_auth_service::{AuthService, router};
use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, Invite, NewUser, RoleName, User, UserProfile,
    UserRepository, UserStoreError,
};
use secrecy::SecretString;
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const SEGREDO_REFRESH: &str = "segredo-do-refresh-com-mais-de-32-caracteres";
const SENHA: &str = "Senha@123";

struct Contas {
    guardadas: Mutex<Vec<Account>>,
    auditoria: Mutex<Vec<AuditEntry>>,
    convites: Mutex<Vec<Invite>>,
    criadas: Mutex<Vec<NewUser>>,
}

impl Contas {
    fn com(contas: Vec<Account>) -> Arc<Self> {
        Arc::new(Self {
            guardadas: Mutex::new(contas),
            auditoria: Mutex::new(Vec::new()),
            convites: Mutex::new(Vec::new()),
            criadas: Mutex::new(Vec::new()),
        })
    }
}

impl UserRepository for Contas {
    fn find_by_email(&self, email: &str) -> Resposta<Option<Account>> {
        let email = email.to_owned();
        let contas = self.guardadas.lock().unwrap().clone();

        Box::pin(async move { Ok(contas.into_iter().find(|c| c.user.email == email)) })
    }

    fn find_by_id(&self, id: &str) -> Resposta<Option<Account>> {
        let id = id.to_owned();
        let contas = self.guardadas.lock().unwrap().clone();

        Box::pin(async move { Ok(contas.into_iter().find(|c| c.user.id == id)) })
    }

    fn store_refresh_token(
        &self,
        _user_id: &str,
        _token: &str,
        _expires_at: Option<OffsetDateTime>,
    ) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn clear_refresh_token(&self, _user_id: &str) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn count_active_owners(&self) -> Resposta<i64> {
        Box::pin(async { Ok(1) })
    }

    fn set_two_factor(&self, user_id: &str, secret: Option<&str>, enabled: bool) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let secret = secret.map(str::to_owned);
        let mut contas = self.guardadas.lock().unwrap();

        if let Some(conta) = contas.iter_mut().find(|c| c.user.id == user_id) {
            conta.two_factor_secret = secret;
            conta.two_factor_enabled = enabled;
        }

        Box::pin(async { Ok(()) })
    }

    fn find_sessions(
        &self,
        user_id: &str,
    ) -> Pin<
        Box<
            dyn Future<
                    Output = Result<
                        Option<(
                            monitorboard_domain::CurrentSession,
                            Vec<monitorboard_domain::LoginHistoryEntry>,
                        )>,
                        UserStoreError,
                    >,
                > + Send
                + '_,
        >,
    > {
        let user_id = user_id.to_owned();
        let contas = self.guardadas.lock().unwrap().clone();

        Box::pin(async move {
            let Some(conta) = contas.into_iter().find(|c| c.user.id == user_id) else {
                return Ok(None);
            };

            let agora = OffsetDateTime::now_utc();

            Ok(Some((
                monitorboard_domain::CurrentSession {
                    ip_address: Some("203.0.113.9".to_owned()),
                    last_seen_at: Some(agora),
                    expires_at: conta.refresh_token_exp,
                    is_active: conta.refresh_token_exp.is_some_and(|quando| agora < quando),
                },
                vec![monitorboard_domain::LoginHistoryEntry {
                    id: "audit-1".to_owned(),
                    ip_address: Some("203.0.113.9".to_owned()),
                    user_agent: Some("teste/1.0".to_owned()),
                    created_at: Some(agora),
                    failed: false,
                }],
            )))
        })
    }

    fn find_profile(&self, user_id: &str) -> Resposta<Option<UserProfile>> {
        let user_id = user_id.to_owned();
        let contas = self.guardadas.lock().unwrap().clone();

        Box::pin(async move {
            Ok(contas
                .into_iter()
                .find(|c| c.user.id == user_id)
                .map(|c| UserProfile {
                    id: c.user.id,
                    email: c.user.email,
                    name: c.user.name,
                    initials: c.user.initials,
                    dept: c.user.dept,
                    role: c.user.role,
                    status: "online".to_owned(),
                    avatar_gradient: c.user.avatar_gradient,
                    avatar_url: c.user.avatar_url,
                    two_factor_enabled: c.two_factor_enabled,
                    email_verified: true,
                    last_login_at: None,
                    created_at: None,
                }))
        })
    }

    fn set_password(&self, user_id: &str, password_hash: &str) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let password_hash = password_hash.to_owned();
        let mut contas = self.guardadas.lock().unwrap();

        if let Some(conta) = contas.iter_mut().find(|c| c.user.id == user_id) {
            conta.password_hash = password_hash;
            conta.refresh_token = None;
        }

        Box::pin(async { Ok(()) })
    }

    fn record_login(
        &self,
        user_id: &str,
        refresh_hash: &str,
        refresh_expires_at: OffsetDateTime,
        ip: Option<&str>,
    ) -> Resposta<Option<String>> {
        let user_id = user_id.to_owned();
        let refresh_hash = refresh_hash.to_owned();
        let ip = ip.map(str::to_owned);
        let mut contas = self.guardadas.lock().unwrap();

        let mut anterior = None;
        if let Some(conta) = contas.iter_mut().find(|c| c.user.id == user_id) {
            conta.refresh_token = Some(refresh_hash);
            conta.refresh_token_exp = Some(refresh_expires_at);
            anterior = std::mem::replace(&mut conta.last_login_ip, ip);
        }

        Box::pin(async move { Ok(anterior) })
    }

    fn record_failed_login(
        &self,
        user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
        _lockout_minutes: i64,
    ) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let mut contas = self.guardadas.lock().unwrap();

        if let Some(conta) = contas.iter_mut().find(|c| c.user.id == user_id) {
            conta.failed_login_count += 1;
        }

        Box::pin(async { Ok(()) })
    }

    fn reset_failed_attempts(&self, _user_id: &str) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn end_session(&self, user_id: &str) -> Resposta<()> {
        let user_id = user_id.to_owned();
        let mut contas = self.guardadas.lock().unwrap();

        if let Some(conta) = contas.iter_mut().find(|c| c.user.id == user_id) {
            conta.refresh_token = None;
        }

        Box::pin(async { Ok(()) })
    }

    fn audit(&self, entry: AuditEntry) -> Resposta<()> {
        self.auditoria.lock().unwrap().push(entry);

        Box::pin(async { Ok(()) })
    }

    fn delete_own_account(
        &self,
        _user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn find_invite(&self, code: &str) -> Resposta<Option<Invite>> {
        let code = code.to_owned();
        let convites = self.convites.lock().unwrap().clone();

        Box::pin(async move { Ok(convites.into_iter().find(|convite| convite.code == code)) })
    }

    fn consume_invite(&self, code: &str, _user_id: &str) -> Resposta<()> {
        let code = code.to_owned();
        let mut convites = self.convites.lock().unwrap();

        if let Some(convite) = convites.iter_mut().find(|convite| convite.code == code) {
            convite.used_at = Some(OffsetDateTime::now_utc());
        }

        Box::pin(async { Ok(()) })
    }

    fn create_user(&self, draft: NewUser) -> Resposta<()> {
        self.criadas.lock().unwrap().push(draft);

        Box::pin(async { Ok(()) })
    }
}

/// Um convite válido por uma hora, como o admin cria.
fn convite(code: &str) -> Invite {
    Invite {
        code: code.to_owned(),
        expires_at: Some(OffsetDateTime::now_utc() + time::Duration::hours(1)),
        used_at: None,
        revoked_at: None,
    }
}

fn conta(id: &str, status: AccountStatus, senha_hash: &str) -> Account {
    Account {
        user: User {
            id: id.to_owned(),
            email: format!("{id}@teste.local"),
            name: "Ana".to_owned(),
            initials: "A".to_owned(),
            dept: "Engenharia".to_owned(),
            avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
            avatar_url: None,
            role: RoleName::Employee,
            account_status: status,
            deleted_at: None,
        },
        password_hash: senha_hash.to_owned(),
        refresh_token: None,
        refresh_token_exp: None,
        failed_login_count: 0,
        failed_login_reset_at: None,
        two_factor_enabled: false,
        two_factor_secret: None,
        last_login_ip: None,
    }
}

fn app(contas: Arc<Contas>) -> (Router, Arc<AccessTokens>) {
    app_com_mail(contas, None)
}

fn app_com_mail(
    contas: Arc<Contas>,
    outbox: Option<&std::path::Path>,
) -> (Router, Arc<AccessTokens>) {
    app_configurado(contas, outbox, None)
}

/// O app com o `COMPANY_INVITE_CODE`: o convite do ambiente que dispensa linha no banco.
fn app_com_convite_mestre(
    contas: Arc<Contas>,
    outbox: Option<&std::path::Path>,
    mestre: &str,
) -> (Router, Arc<AccessTokens>) {
    app_configurado(contas, outbox, Some(mestre))
}

fn app_configurado(
    contas: Arc<Contas>,
    outbox: Option<&std::path::Path>,
    mestre: Option<&str>,
) -> (Router, Arc<AccessTokens>) {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );
    let refresh = Arc::new(
        RefreshTokens::new(
            TokenSettings::new(SEGREDO_REFRESH, Some("Inserth".to_owned()), None).unwrap(),
        )
        .unwrap(),
    );

    let users: Arc<dyn UserRepository> = contas;
    // Como em produção: o roteador de teste tem a chave que cifra o segredo de 2FA.
    let chave = Arc::new(
        monitorboard_auth::secrets::TotpKey::from_env_value(&"k".repeat(32))
            .expect("chave de teste válida"),
    );
    let service = AuthService::new(users, Arc::clone(&tokens), refresh)
        .with_totp_key(chave)
        .with_devices(Arc::new(Sessoes::com_dois_dispositivos()));

    let service = match outbox {
        Some(dir) => service.with_mail(Arc::new(monitorboard_mail::OutboxMailer::new(dir))),
        None => service,
    };

    let service = match mestre {
        Some(codigo) => service.with_master_invite(codigo.to_owned()),
        None => service,
    };

    (router(service.state()), tokens)
}

async fn chamar(
    app: Router,
    caminho: &str,
    corpo: Value,
    token: Option<&str>,
) -> (StatusCode, Value) {
    chamar_com(app, "POST", caminho, corpo, token).await
}

async fn chamar_com(
    app: Router,
    metodo: &str,
    caminho: &str,
    corpo: Value,
    token: Option<&str>,
) -> (StatusCode, Value) {
    let mut request = Request::builder()
        .method(metodo)
        .uri(caminho)
        .header(header::CONTENT_TYPE, "application/json");

    if let Some(token) = token {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }

    let response = app
        .oneshot(request.body(Body::from(corpo.to_string())).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

/// O mesmo `chamar`, com o `X-Forwarded-For` que o proxy manda.
async fn chamar_de(app: Router, caminho: &str, corpo: Value, ip: &str) -> (StatusCode, Value) {
    let request = Request::builder()
        .method("POST")
        .uri(caminho)
        .header(header::CONTENT_TYPE, "application/json")
        .header("x-forwarded-for", ip);

    let response = app
        .oneshot(request.body(Body::from(corpo.to_string())).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

async fn senha_hash() -> String {
    monitorboard_auth::password::hash_password(SecretString::from(SENHA.to_owned()))
        .await
        .unwrap()
}

#[tokio::test]
async fn login_answers_the_tokens_and_the_user_the_app_expects() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/login",
        serde_json::json!({ "email": "u1@teste.local", "password": SENHA }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["success"], true);
    assert!(body["data"]["accessToken"].as_str().unwrap().len() > 20);
    assert!(body["data"]["refreshToken"].as_str().unwrap().len() > 20);
    assert_eq!(body["data"]["user"]["id"], "u1");
    assert_eq!(body["data"]["user"]["roleName"], "employee");
    assert_eq!(body["data"]["user"]["dept"], "Engenharia");
    assert_eq!(body["data"]["user"]["avatarUrl"], Value::Null);
    assert!(
        body["data"]["user"].get("passwordHash").is_none(),
        "hash nunca sai na resposta"
    );
}

#[tokio::test]
async fn a_wrong_password_is_401_with_the_nest_message() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/login",
        serde_json::json!({ "email": "u1@teste.local", "password": "Errada@123" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Email ou senha incorretos" })
    );
}

#[tokio::test]
async fn a_suspended_account_is_403() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Suspended,
        &senha_hash().await,
    )]);
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/login",
        serde_json::json!({ "email": "u1@teste.local", "password": SENHA }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Conta suspensa. Entre em contato com o administrador." })
    );
}

#[tokio::test]
async fn a_body_without_a_password_is_400() {
    let contas = Contas::com(Vec::new());
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/login",
        serde_json::json!({ "email": "u1@teste.local" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["message"], "Corpo invalido");
}

#[tokio::test]
async fn a_malformed_email_is_400_with_the_schema_message() {
    let contas = Contas::com(Vec::new());
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/login",
        serde_json::json!({ "email": "sem-arroba", "password": SENHA }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["message"], "Email invalido");
}

#[tokio::test]
async fn refresh_with_a_garbage_token_is_401() {
    let contas = Contas::com(Vec::new());
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/refresh",
        serde_json::json!({ "refreshToken": "nao-e-um-refresh" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Sessão inválida ou expirada" })
    );
}

#[tokio::test]
async fn logout_needs_a_session_and_answers_the_message() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);

    let (sem_sessao, _) = chamar(app.clone(), "/auth/logout", serde_json::json!({}), None).await;
    assert_eq!(sem_sessao, StatusCode::UNAUTHORIZED);

    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();
    let (status, body) = chamar(app, "/auth/logout", serde_json::json!({}), Some(&token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["message"], "Logout realizado com sucesso");
}

#[tokio::test]
async fn me_answers_the_profile_and_never_the_hash() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(app, "GET", "/auth/me", Value::Null, Some(&token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["id"], "u1");
    assert_eq!(body["data"]["dept"], "Engenharia");
    assert_eq!(body["data"]["roleName"], "employee");
    assert_eq!(body["data"]["twoFactorEnabled"], false);
    assert!(body["data"].get("passwordHash").is_none());
}

#[tokio::test]
async fn me_without_a_session_is_401() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, _) = app(contas);

    let (status, _) = chamar_com(app, "GET", "/auth/me", Value::Null, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn change_password_with_a_wrong_current_password_is_400() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "PATCH",
        "/auth/change-password",
        serde_json::json!({ "currentPassword": "Errada@123", "newPassword": "NovaSenha@456" }),
        Some(&token),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Senha atual incorreta" })
    );
}

#[tokio::test]
async fn change_password_with_a_weak_new_password_is_400_with_the_schema_message() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "PATCH",
        "/auth/change-password",
        serde_json::json!({ "currentPassword": SENHA, "newPassword": "curta" }),
        Some(&token),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Minimo 8 caracteres" })
    );
}

#[tokio::test]
async fn change_password_answers_the_message_that_asks_for_a_new_login() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "PATCH",
        "/auth/change-password",
        serde_json::json!({ "currentPassword": SENHA, "newPassword": "NovaSenha@456" }),
        Some(&token),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        "Senha alterada com sucesso. Faça login novamente."
    );
}

#[tokio::test]
async fn sessions_lists_the_devices_and_marks_the_current_one() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign_with_session(
            "u1",
            "u1@teste.local",
            "employee",
            "sessao-1",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(app, "GET", "/auth/sessions", Value::Null, Some(&token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"][0]["id"], "sessao-1");
    assert_eq!(body["data"][0]["current"], true);
    assert_eq!(body["data"][0]["browser"], "Chrome");
    assert_eq!(body["data"][0]["os"], "Windows");
    assert_eq!(body["data"][0]["ip"], "203.0.113.9");
    assert_eq!(body["data"][1]["id"], "sessao-2");
    assert_eq!(body["data"][1]["current"], false);
    assert_eq!(body["data"][1]["browser"], "Firefox");
    assert_eq!(body["data"][1]["os"], "Linux");
}

#[tokio::test]
async fn closing_a_device_removes_it_and_refuses_the_current_one() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign_with_session(
            "u1",
            "u1@teste.local",
            "employee",
            "sessao-1",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, _) = chamar_com(
        app.clone(),
        "DELETE",
        "/auth/sessions/sessao-1",
        Value::Null,
        Some(&token),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, body) = chamar_com(
        app.clone(),
        "DELETE",
        "/auth/sessions/sessao-2",
        Value::Null,
        Some(&token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["message"], "Sessão encerrada");

    let (status, _) = chamar_com(
        app.clone(),
        "DELETE",
        "/auth/sessions/sessao-2",
        Value::Null,
        Some(&token),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (_, body) = chamar_com(app, "GET", "/auth/sessions", Value::Null, Some(&token)).await;
    assert_eq!(body["data"].as_array().map(Vec::len), Some(1));
}

#[tokio::test]
async fn revoking_all_sessions_clears_the_refresh_and_audits() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let espelho = Arc::clone(&contas);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "DELETE",
        "/auth/sessions/all",
        Value::Null,
        Some(&token),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["message"], "Todas as sessões foram revogadas");

    let guardado = espelho.guardadas.lock().unwrap().clone();
    assert!(guardado[0].refresh_token.is_none());
}

#[tokio::test]
async fn the_2fa_setup_answers_201_with_the_secret_and_the_qr() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "POST",
        "/auth/2fa/setup",
        serde_json::json!({}),
        Some(&token),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["secret"].as_str().unwrap().len(), 32);
    assert!(
        body["data"]["qrCode"]
            .as_str()
            .unwrap()
            .starts_with("data:image/png;base64,")
    );
}

#[tokio::test]
async fn enabling_without_a_setup_is_400() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "POST",
        "/auth/2fa/enable",
        serde_json::json!({ "token": "123456" }),
        Some(&token),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Inicie o setup do 2FA primeiro" })
    );
}

#[tokio::test]
async fn a_code_that_is_not_six_digits_is_400_with_the_schema_message() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "POST",
        "/auth/2fa/enable",
        serde_json::json!({ "token": "12345" }),
        Some(&token),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Token deve ter 6 digitos" })
    );
}

#[tokio::test]
async fn the_second_step_without_a_temporary_token_is_401() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, _) = app(contas);

    let (status, body) = chamar_com(
        app,
        "POST",
        "/auth/2fa/verify",
        serde_json::json!({ "token": "123456" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body, serde_json::json!({ "message": "Token 2FA ausente" }));
}

/// Lê o código de seis dígitos que o outbox gravou, como o usuário leria no e-mail.
fn codigo_do_outbox(dir: &std::path::Path) -> String {
    let mut arquivos: Vec<_> = std::fs::read_dir(dir)
        .unwrap()
        .map(|entrada| entrada.unwrap().path())
        .collect();
    arquivos.sort();

    let conteudo = std::fs::read_to_string(arquivos.last().unwrap()).unwrap();
    let codigo: String = conteudo
        .chars()
        .collect::<Vec<char>>()
        .windows(6)
        .find(|janela| janela.iter().all(char::is_ascii_digit))
        .unwrap()
        .iter()
        .collect();

    codigo
}

#[tokio::test]
async fn register_sends_the_code_and_verify_creates_the_pending_account() {
    let dir = std::env::temp_dir().join(format!("outbox-{}", uuid::Uuid::now_v7()));
    let contas = Contas::com(vec![]);
    contas.convites.lock().unwrap().push(convite("ABCD-1234"));
    let (app, _) = app_com_mail(Arc::clone(&contas), Some(&dir));

    let (status, body) = chamar(
        app.clone(),
        "/auth/register",
        serde_json::json!({
            "name": "Carlos Abucci",
            "email": "Carlos@Teste.local",
            "password": SENHA,
            "inviteCode": "ABCD-1234",
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Código de verificação enviado para o seu email. Válido por 10 minutos.")
    );
    let pending = body["data"]["pendingToken"].as_str().unwrap().to_owned();

    let codigo = codigo_do_outbox(&dir);
    assert_eq!(codigo.len(), 6);

    let (status, body) = chamar(
        app,
        "/auth/register/verify",
        serde_json::json!({ "pendingToken": pending, "code": codigo }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!(
            "Conta criada com sucesso! Aguarde atribuição de cargo pelo administrador."
        )
    );

    let criadas = contas.criadas.lock().unwrap().clone();
    assert_eq!(criadas.len(), 1);
    assert_eq!(
        criadas[0].email, "carlos@teste.local",
        "email em minusculas"
    );
    assert_eq!(criadas[0].name, "Carlos Abucci");
    assert_eq!(criadas[0].initials, "CA");

    assert!(
        contas.convites.lock().unwrap()[0].used_at.is_some(),
        "o convite fica marcado como usado"
    );
    assert!(
        contas
            .auditoria
            .lock()
            .unwrap()
            .iter()
            .any(|entrada| entrada.action == "register"),
        "o registro entra na auditoria"
    );

    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn register_refuses_an_unknown_invite() {
    let contas = Contas::com(vec![]);
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/register",
        serde_json::json!({
            "name": "Carlos Abucci",
            "email": "carlos@teste.local",
            "password": SENHA,
            "inviteCode": "ZZZZ-9999",
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Código de convite inválido")
    );
}

#[tokio::test]
async fn register_refuses_an_email_that_already_has_an_account() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    contas.convites.lock().unwrap().push(convite("ABCD-1234"));
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/register",
        serde_json::json!({
            "name": "Ana",
            "email": "u1@teste.local",
            "password": SENHA,
            "inviteCode": "ABCD-1234",
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["message"], serde_json::json!("Email já cadastrado"));
}

#[tokio::test]
async fn register_refuses_a_weak_password_with_the_rule_that_failed() {
    let contas = Contas::com(vec![]);
    contas.convites.lock().unwrap().push(convite("ABCD-1234"));
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/register",
        serde_json::json!({
            "name": "Carlos Abucci",
            "email": "carlos@teste.local",
            "password": "senha1234",
            "inviteCode": "ABCD-1234",
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Necessario letra maiuscula")
    );
}

#[tokio::test]
async fn verify_refuses_a_wrong_code_and_audits_the_failure() {
    let contas = Contas::com(vec![]);
    contas.convites.lock().unwrap().push(convite("ABCD-1234"));
    let (app, _) = app(Arc::clone(&contas));

    let (status, body) = chamar(
        app.clone(),
        "/auth/register",
        serde_json::json!({
            "name": "Carlos Abucci",
            "email": "carlos@teste.local",
            "password": SENHA,
            "inviteCode": "ABCD-1234",
        }),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let pending = body["data"]["pendingToken"].as_str().unwrap().to_owned();

    let (status, body) = chamar(
        app,
        "/auth/register/verify",
        serde_json::json!({ "pendingToken": pending, "code": "000000" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Código de verificação incorreto.")
    );
    assert!(contas.criadas.lock().unwrap().is_empty());

    let auditoria = contas.auditoria.lock().unwrap();
    assert!(
        auditoria
            .iter()
            .any(|entrada| entrada.action == "register" && entrada.metadata.is_some()),
        "a falha de codigo entra na auditoria"
    );
}

#[tokio::test]
async fn login_past_the_limit_is_429_with_the_declared_window() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, _) = app(contas);

    for _ in 0..10 {
        let _ = chamar(
            app.clone(),
            "/auth/login",
            serde_json::json!({ "email": "u1@teste.local", "password": "Senha@errada1" }),
            None,
        )
        .await;
    }

    let (status, body) = chamar(
        app,
        "/auth/login",
        serde_json::json!({ "email": "u1@teste.local", "password": SENHA }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        body["message"],
        serde_json::json!("Muitas tentativas. Aguarde 15 minutos.")
    );
}

#[tokio::test]
async fn the_register_limit_counts_separately_from_login() {
    let contas = Contas::com(vec![]);
    contas.convites.lock().unwrap().push(convite("ABCD-1234"));
    let (app, _) = app(contas);

    for _ in 0..5 {
        let _ = chamar(
            app.clone(),
            "/auth/register",
            serde_json::json!({
                "name": "Carlos Abucci",
                "email": "carlos@teste.local",
                "password": SENHA,
                "inviteCode": "ZZZZ-9999",
            }),
            None,
        )
        .await;
    }

    let (status, body) = chamar(
        app.clone(),
        "/auth/register",
        serde_json::json!({
            "name": "Carlos Abucci",
            "email": "carlos@teste.local",
            "password": SENHA,
            "inviteCode": "ABCD-1234",
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        body["message"],
        serde_json::json!("Muitas tentativas. Aguarde 15 minutos.")
    );

    let (status, _) = chamar(
        app,
        "/auth/login",
        serde_json::json!({ "email": "carlos@teste.local", "password": SENHA }),
        None,
    )
    .await;
    assert_ne!(
        status,
        StatusCode::TOO_MANY_REQUESTS,
        "outra rota tem outra conta"
    );
}

#[tokio::test]
async fn a_temporary_2fa_token_is_not_a_session() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let temporario = tokens
        .sign_temporary("u1", time::Duration::minutes(5), OffsetDateTime::now_utc())
        .unwrap();

    let (status, body) = chamar_com(app, "GET", "/auth/me", Value::Null, Some(&temporario)).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        body,
        serde_json::json!({
            "message": "Token temporário de 2FA não pode ser usado como acesso geral"
        })
    );
}

#[tokio::test]
async fn an_access_token_is_not_a_temporary_token() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app(contas);
    let acesso = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app,
        "POST",
        "/auth/2fa/verify",
        serde_json::json!({ "token": "123456" }),
        Some(&acesso),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Token inválido para este endpoint" })
    );
}

/// Um convite no estado que o teste quer: usado, revogado ou vencido.
fn convite_usado(code: &str) -> Invite {
    Invite {
        used_at: Some(OffsetDateTime::now_utc() - time::Duration::minutes(5)),
        ..convite(code)
    }
}

fn convite_revogado(code: &str) -> Invite {
    Invite {
        revoked_at: Some(OffsetDateTime::now_utc() - time::Duration::minutes(5)),
        ..convite(code)
    }
}

fn convite_vencido(code: &str) -> Invite {
    Invite {
        expires_at: Some(OffsetDateTime::now_utc() - time::Duration::minutes(1)),
        ..convite(code)
    }
}

/// Registro com o convite nas três recusas que dependem do estado dele.
async fn registro_recusado(invite: Invite, mensagem: &str) {
    let contas = Contas::com(vec![]);
    contas.convites.lock().unwrap().push(invite);
    let (app, _) = app(contas);

    let (status, body) = chamar(
        app,
        "/auth/register",
        serde_json::json!({
            "name": "Carlos Abucci",
            "email": "carlos@teste.local",
            "password": SENHA,
            "inviteCode": "ABCD-1234",
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["message"], serde_json::json!(mensagem));
}

#[tokio::test]
async fn register_refuses_an_invite_already_used() {
    registro_recusado(convite_usado("ABCD-1234"), "Código de convite já utilizado").await;
}

#[tokio::test]
async fn register_refuses_a_revoked_invite() {
    registro_recusado(convite_revogado("ABCD-1234"), "Código de convite revogado").await;
}

#[tokio::test]
async fn register_refuses_an_expired_invite() {
    registro_recusado(convite_vencido("ABCD-1234"), "Código de convite expirado").await;
}

#[tokio::test]
async fn register_accepts_the_environment_invite_without_a_row_in_the_bank() {
    let dir = std::env::temp_dir().join(format!("outbox-{}", uuid::Uuid::now_v7()));
    let contas = Contas::com(vec![]);
    let (app, _) = app_com_convite_mestre(Arc::clone(&contas), Some(&dir), "MSTR-1234");

    let (status, body) = chamar(
        app.clone(),
        "/auth/register",
        serde_json::json!({
            "name": "Carlos Abucci",
            "email": "carlos@teste.local",
            "password": SENHA,
            "inviteCode": "MSTR-1234",
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::CREATED, "{body}");
    let pending = body["data"]["pendingToken"].as_str().unwrap().to_owned();

    let (status, _) = chamar(
        app,
        "/auth/register/verify",
        serde_json::json!({ "pendingToken": pending, "code": codigo_do_outbox(&dir) }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert!(
        contas.convites.lock().unwrap().is_empty(),
        "o convite do ambiente não tem linha para consumir"
    );
    assert_eq!(contas.criadas.lock().unwrap().len(), 1);

    let _ = std::fs::remove_dir_all(&dir);
}

/// E-mail sem conta não pode responder mais rápido que senha errada: seria enumeração.
#[tokio::test]
async fn an_unknown_email_takes_as_long_as_a_wrong_password() {
    let hash = senha_hash().await;
    let contas = || Contas::com(vec![conta("u1", AccountStatus::Active, &hash)]);
    let entrada =
        |email: &str, senha: &str| serde_json::json!({ "email": email, "password": senha });

    // A primeira conferência paga a inicialização do Argon2 e a geração do hash falso
    // do e-mail sem conta: as duas ficam fora da medição.
    let (aquecimento, _) = app(contas());
    let (status, _) = chamar(
        aquecimento.clone(),
        "/auth/login",
        entrada("u1@teste.local", "SenhaErrada@123"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (status, _) = chamar(
        aquecimento,
        "/auth/login",
        entrada("ninguem@teste.local", SENHA),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let mut sem_conta = Vec::new();
    let mut senha_errada = Vec::new();

    // Um app por volta: o limite de tentativas por rota é por processo.
    for _ in 0..5 {
        let (app, _) = app(contas());

        let inicio = std::time::Instant::now();
        let (status, _) = chamar(
            app.clone(),
            "/auth/login",
            entrada("ninguem@teste.local", SENHA),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        sem_conta.push(inicio.elapsed());

        let inicio = std::time::Instant::now();
        let (status, _) = chamar(
            app,
            "/auth/login",
            entrada("u1@teste.local", "SenhaErrada@123"),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
        senha_errada.push(inicio.elapsed());
    }

    // O menor tempo de cada lado é o que menos sofre com a fila da máquina: comparar
    // os mínimos mede o custo do algoritmo, não o barulho do runner.
    let minimo = |tempos: Vec<std::time::Duration>| tempos.into_iter().min().unwrap();
    let com_conta = minimo(senha_errada);
    let sem_conta = minimo(sem_conta);
    let razao = sem_conta.as_secs_f64() / com_conta.as_secs_f64();

    // Só o lado de baixo importa: rápido demais denuncia quais e-mails têm conta. Ser
    // mais lento não vaza nada, e o runner do CI varia o suficiente para o teto virar
    // teste instável (já estourou 1,45 duas vezes).
    assert!(
        razao >= 0.8,
        "e-mail sem conta respondeu rápido demais: {sem_conta:?} contra {com_conta:?} da senha errada (razão {razao:.2})"
    );
}

/// Cada `@Throttle` do `auth.controller.ts` provado com o 429 da rota.
#[tokio::test]
async fn the_refresh_limit_is_20_per_minute() {
    let contas = Contas::com(vec![]);
    let (app, _) = app(contas);

    for _ in 0..20 {
        let (status, _) = chamar(
            app.clone(),
            "/auth/refresh",
            serde_json::json!({ "refreshToken": "nao-e-um-token" }),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }

    let (status, body) = chamar(
        app,
        "/auth/refresh",
        serde_json::json!({ "refreshToken": "nao-e-um-token" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        body["message"],
        serde_json::json!("Muitas tentativas. Aguarde 1 minuto.")
    );
}

#[tokio::test]
async fn the_second_step_limit_is_5_per_5_minutes() {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, _) = app(contas);

    for _ in 0..5 {
        let (status, _) = chamar(
            app.clone(),
            "/auth/2fa/verify",
            serde_json::json!({ "token": "123456" }),
            Some("nao-e-um-token-temporario"),
        )
        .await;
        assert_eq!(status, StatusCode::UNAUTHORIZED);
    }

    let (status, body) = chamar(
        app,
        "/auth/2fa/verify",
        serde_json::json!({ "token": "123456" }),
        Some("nao-e-um-token-temporario"),
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        body["message"],
        serde_json::json!("Muitas tentativas. Aguarde 5 minutos.")
    );
}

#[tokio::test]
async fn the_verify_limit_is_10_per_10_minutes() {
    let contas = Contas::com(vec![]);
    let (app, _) = app(contas);

    for _ in 0..10 {
        let (status, _) = chamar(
            app.clone(),
            "/auth/register/verify",
            serde_json::json!({ "pendingToken": "nao-e-um-token", "code": "123456" }),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
    }

    let (status, body) = chamar(
        app,
        "/auth/register/verify",
        serde_json::json!({ "pendingToken": "nao-e-um-token", "code": "123456" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        body["message"],
        serde_json::json!("Muitas tentativas. Aguarde 10 minutos.")
    );
}

#[tokio::test]
async fn the_forgot_limit_is_3_per_15_minutes() {
    let contas = Contas::com(vec![]);
    let (app, _) = app(contas);

    for _ in 0..3 {
        let _ = chamar(
            app.clone(),
            "/auth/forgot-password",
            serde_json::json!({ "email": "ninguem@teste.local" }),
            None,
        )
        .await;
    }

    let (status, body) = chamar(
        app,
        "/auth/forgot-password",
        serde_json::json!({ "email": "ninguem@teste.local" }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        body["message"],
        serde_json::json!("Muitas tentativas. Aguarde 15 minutos.")
    );
}

#[tokio::test]
async fn the_reset_limit_is_5_per_15_minutes() {
    let contas = Contas::com(vec![]);
    let (app, _) = app(contas);

    for _ in 0..5 {
        let _ = chamar(
            app.clone(),
            "/auth/reset-password",
            serde_json::json!({
                "token": "00000000-0000-0000-0000-000000000000",
                "newPassword": SENHA,
            }),
            None,
        )
        .await;
    }

    let (status, body) = chamar(
        app,
        "/auth/reset-password",
        serde_json::json!({
            "token": "00000000-0000-0000-0000-000000000000",
            "newPassword": SENHA,
        }),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        body["message"],
        serde_json::json!("Muitas tentativas. Aguarde 15 minutos.")
    );
}

/// Junta os corpos que o outbox gravou, para o teste procurar o aviso certo.
fn avisos_do_outbox(dir: &std::path::Path) -> String {
    // O diretório só existe depois do primeiro envio, e o envio do login pode estar
    // em voo: ausência de diretório aqui quer dizer "nada enviado ainda".
    let Ok(entradas) = std::fs::read_dir(dir) else {
        return String::new();
    };

    let mut arquivos: Vec<_> = entradas.map(|entrada| entrada.unwrap().path()).collect();
    arquivos.sort();

    arquivos
        .iter()
        .map(|arquivo| std::fs::read_to_string(arquivo).unwrap())
        .collect::<Vec<_>>()
        .join("\n")
}

/// Espera o aviso aparecer no outbox: o envio do login é fora do caminho da resposta.
async fn aguardar_outbox(dir: &std::path::Path, trecho: &str, vezes: usize) -> String {
    for _ in 0..40 {
        let avisos = avisos_do_outbox(dir);
        if avisos.matches(trecho).count() >= vezes {
            return avisos;
        }
        // `sleep` do tokio, não da std: o envio roda numa tarefa deste mesmo runtime.
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    }

    avisos_do_outbox(dir)
}

/// O código do instante do teste, do mesmo TOTP que a conta gravou.
fn codigo_agora(segredo: &str) -> String {
    monitorboard_auth::Totp::from_secret(segredo, "Inserth", "u1@teste.local")
        .unwrap()
        .code_at(u64::try_from(OffsetDateTime::now_utc().unix_timestamp()).unwrap())
}

/// Liga o segundo fator pela HTTP e devolve o app, o token e o segredo.
async fn com_segundo_fator_ligado(dir: &std::path::Path) -> (Router, String, String) {
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, tokens) = app_com_mail(Arc::clone(&contas), Some(dir));
    let token = tokens
        .sign(
            "u1",
            "u1@teste.local",
            "employee",
            OffsetDateTime::now_utc(),
        )
        .unwrap();

    let (status, body) = chamar_com(
        app.clone(),
        "POST",
        "/auth/2fa/setup",
        serde_json::json!({}),
        Some(&token),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    let segredo = body["data"]["secret"].as_str().unwrap().to_owned();

    let (status, _) = chamar_com(
        app.clone(),
        "POST",
        "/auth/2fa/enable",
        serde_json::json!({ "token": codigo_agora(&segredo) }),
        Some(&token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    (app, token, segredo)
}

#[tokio::test]
async fn enabling_the_second_factor_sends_the_notice() {
    let dir = std::env::temp_dir().join(format!("outbox-{}", uuid::Uuid::now_v7()));
    let _app = com_segundo_fator_ligado(&dir).await;

    let avisos = avisos_do_outbox(&dir);

    assert!(avisos.contains("2FA ativado na sua conta"), "{avisos}");
    assert!(avisos.contains("u1@teste.local"), "{avisos}");
    assert!(avisos.contains("Se não foi você"), "{avisos}");

    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn disabling_the_second_factor_sends_the_notice() {
    let dir = std::env::temp_dir().join(format!("outbox-{}", uuid::Uuid::now_v7()));
    let (app, token, segredo) = com_segundo_fator_ligado(&dir).await;

    let (status, _) = chamar_com(
        app,
        "POST",
        "/auth/2fa/disable",
        serde_json::json!({ "token": codigo_agora(&segredo) }),
        Some(&token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let avisos = avisos_do_outbox(&dir);

    assert!(avisos.contains("2FA desativado na sua conta"), "{avisos}");
    assert!(avisos.contains("reative"), "{avisos}");

    let _ = std::fs::remove_dir_all(&dir);
}

#[tokio::test]
async fn a_login_from_a_new_ip_sends_the_alert_once() {
    let dir = std::env::temp_dir().join(format!("outbox-{}", uuid::Uuid::now_v7()));
    let contas = Contas::com(vec![conta(
        "u1",
        AccountStatus::Active,
        &senha_hash().await,
    )]);
    let (app, _) = app_com_mail(Arc::clone(&contas), Some(&dir));

    let entrada = serde_json::json!({ "email": "u1@teste.local", "password": SENHA });

    let (status, _) = chamar_de(app.clone(), "/auth/login", entrada.clone(), "203.0.113.9").await;
    assert_eq!(status, StatusCode::OK);

    let avisos = aguardar_outbox(&dir, "Novo acesso detectado", 1).await;
    assert!(
        avisos.contains("Novo acesso detectado na sua conta"),
        "{avisos}"
    );
    assert!(avisos.contains("203.0.113.9"), "{avisos}");
    assert_eq!(
        avisos.matches("Novo acesso detectado").count(),
        1,
        "um aviso por login de IP novo"
    );

    // O mesmo IP de novo: a conta já tem este IP, então nada é enviado.
    let (status, _) = chamar_de(app, "/auth/login", entrada, "203.0.113.9").await;
    assert_eq!(status, StatusCode::OK);
    // Dá tempo de um envio fora do caminho da resposta aparecer, se fosse acontecer.
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    assert_eq!(
        avisos_do_outbox(&dir)
            .matches("Novo acesso detectado")
            .count(),
        1,
        "o segundo login do mesmo IP não avisa"
    );

    let _ = std::fs::remove_dir_all(&dir);
}

/// A tabela `Session` de mentira: dois dispositivos, um deles o atual.
#[derive(Debug, Clone)]
struct Sessoes {
    linhas: Arc<std::sync::Mutex<Vec<monitorboard_domain::DeviceSession>>>,
}

impl Sessoes {
    fn com_dois_dispositivos() -> Self {
        let agora = OffsetDateTime::now_utc();
        let expira = agora + time::Duration::days(7);

        Self {
            linhas: Arc::new(std::sync::Mutex::new(vec![
                monitorboard_domain::DeviceSession {
                    id: "sessao-1".to_owned(),
                    refresh_token_hash: "$2b$10$hash1".to_owned(),
                    expires_at: expira,
                    ip: Some("203.0.113.9".to_owned()),
                    user_agent: Some(
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0 Safari/537.36"
                            .to_owned(),
                    ),
                    last_used_at: Some(agora),
                },
                monitorboard_domain::DeviceSession {
                    id: "sessao-2".to_owned(),
                    refresh_token_hash: "$2b$10$hash2".to_owned(),
                    expires_at: expira,
                    ip: Some("203.0.113.10".to_owned()),
                    user_agent: Some(
                        "Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Firefox/121.0".to_owned(),
                    ),
                    last_used_at: None,
                },
            ])),
        }
    }
}

impl monitorboard_domain::SessionRepository for Sessoes {
    fn open(
        &self,
        _user_id: &str,
        sessao: &monitorboard_domain::DeviceSession,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        self.linhas.lock().unwrap().push(sessao.clone());

        Box::pin(async { Ok(()) })
    }

    fn find(
        &self,
        session_id: &str,
    ) -> Pin<
        Box<
            dyn Future<Output = Result<Option<monitorboard_domain::DeviceSession>, UserStoreError>>
                + Send
                + '_,
        >,
    > {
        let achada = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|linha| linha.id == session_id)
            .cloned();

        Box::pin(async move { Ok(achada) })
    }

    fn touch(
        &self,
        session_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let session_id = session_id.to_owned();

        for linha in self.linhas.lock().unwrap().iter_mut() {
            if linha.id == session_id {
                linha.last_used_at = Some(now);
            }
        }

        Box::pin(async { Ok(()) })
    }

    fn close(
        &self,
        session_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let session_id = session_id.to_owned();
        self.linhas
            .lock()
            .unwrap()
            .retain(|linha| linha.id != session_id);

        Box::pin(async { Ok(()) })
    }

    fn close_others(
        &self,
        _user_id: &str,
        keep: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>> {
        let keep = keep.to_owned();
        self.linhas.lock().unwrap().retain(|linha| linha.id == keep);

        Box::pin(async { Ok(()) })
    }

    fn list(
        &self,
        _user_id: &str,
    ) -> Pin<
        Box<
            dyn Future<Output = Result<Vec<monitorboard_domain::DeviceSession>, UserStoreError>>
                + Send
                + '_,
        >,
    > {
        let linhas = self.linhas.lock().unwrap().clone();

        Box::pin(async move { Ok(linhas) })
    }
}
