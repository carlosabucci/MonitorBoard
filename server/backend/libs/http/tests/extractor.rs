//! O extractor de sessão e a checagem de permissão, exercitados por HTTP de verdade.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use axum::Json;
use axum::Router;
use axum::extract::FromRef;
use axum::http::{Request, StatusCode, header};
use axum::routing::get;
use http_body_util::BodyExt;
use monitorboard_auth::{AccessTokens, Authenticator, Requirement, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, Permission, RoleName, User, UserProfile, UserRepository,
    UserStoreError,
};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

struct Contas(Vec<Account>);

impl UserRepository for Contas {
    fn find_by_email(&self, _email: &str) -> Resposta<Option<Account>> {
        Box::pin(async { Ok(None) })
    }

    fn find_by_id(&self, id: &str) -> Resposta<Option<Account>> {
        let id = id.to_owned();
        let contas = self.0.clone();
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

    fn set_two_factor(
        &self,
        _user_id: &str,
        _secret: Option<&str>,
        _enabled: bool,
    ) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn find_sessions(
        &self,
        _user_id: &str,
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
        Box::pin(async { Ok(None) })
    }

    fn find_profile(&self, _user_id: &str) -> Resposta<Option<UserProfile>> {
        Box::pin(async { Ok(None) })
    }

    fn set_password(&self, _user_id: &str, _password_hash: &str) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn record_login(
        &self,
        _user_id: &str,
        _refresh_hash: &str,
        _refresh_expires_at: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Resposta<Option<String>> {
        Box::pin(async { Ok(None) })
    }

    fn record_failed_login(
        &self,
        _user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
        _lockout_minutes: i64,
    ) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn reset_failed_attempts(&self, _user_id: &str) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn end_session(&self, _user_id: &str) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn audit(&self, _entry: AuditEntry) -> Resposta<()> {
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

    fn find_invite(&self, _code: &str) -> Resposta<Option<monitorboard_domain::Invite>> {
        Box::pin(async { Ok(None) })
    }

    fn consume_invite(&self, _code: &str, _user_id: &str) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }

    fn create_user(&self, _draft: monitorboard_domain::NewUser) -> Resposta<()> {
        Box::pin(async { Ok(()) })
    }
}

#[derive(Clone)]
struct Estado {
    auth: Authenticator,
}

impl FromRef<Estado> for Authenticator {
    fn from_ref(state: &Estado) -> Self {
        state.auth.clone()
    }
}

async fn me(CurrentUser(user): CurrentUser) -> Json<Value> {
    Json(serde_json::json!({ "id": user.id, "role": user.role.as_str() }))
}

async fn folha(CurrentUser(user): CurrentUser) -> Result<&'static str, ApiError> {
    require(&user, &Requirement::permissions([Permission::ViewPayroll]))?;
    Ok("ok")
}

async fn sem_exigencia(CurrentUser(_user): CurrentUser) -> &'static str {
    "ok"
}

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";

fn conta(id: &str, role: RoleName, status: AccountStatus) -> Account {
    Account {
        user: User {
            id: id.to_owned(),
            email: format!("{id}@teste.local"),
            name: "Ana".to_owned(),
            initials: "A".to_owned(),
            dept: String::new(),
            avatar_gradient: String::new(),
            avatar_url: None,
            role,
            account_status: status,
            deleted_at: None,
        },
        password_hash: "hash".to_owned(),
        refresh_token: None,
        refresh_token_exp: None,
        failed_login_count: 0,
        failed_login_reset_at: None,
        two_factor_enabled: false,
        two_factor_secret: None,
        last_login_ip: None,
    }
}

fn app(contas: Vec<Account>) -> (Router, Arc<AccessTokens>) {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );
    let auth = Authenticator::new(Arc::clone(&tokens), Arc::new(Contas(contas)));
    let router = Router::new()
        .route("/me", get(me))
        .route("/folha", get(folha))
        .route("/livre", get(sem_exigencia))
        .with_state(Estado { auth });

    (router, tokens)
}

async fn chamar(router: Router, caminho: &str, token: Option<&str>) -> (StatusCode, Value) {
    let mut request = Request::builder().uri(caminho);
    if let Some(token) = token {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }

    let response = router
        .oneshot(request.body(axum::body::Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let body = serde_json::from_slice(&bytes).unwrap_or(Value::Null);

    (status, body)
}

fn token(tokens: &AccessTokens, id: &str, role: RoleName) -> String {
    tokens
        .sign(
            id,
            "ana@teste.local",
            role.as_str(),
            OffsetDateTime::now_utc(),
        )
        .unwrap()
}

#[tokio::test]
async fn a_request_without_a_token_is_401_with_the_passport_wording() {
    let (router, _) = app(vec![conta("u1", RoleName::Employee, AccountStatus::Active)]);

    let (status, body) = chamar(router, "/me", None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body, serde_json::json!({ "message": "Unauthorized" }));
}

#[tokio::test]
async fn a_malformed_token_is_401() {
    let (router, _) = app(vec![conta("u1", RoleName::Employee, AccountStatus::Active)]);

    let (status, body) = chamar(router, "/me", Some("nao-e-um-token")).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body["message"], "Unauthorized");
}

#[tokio::test]
async fn a_valid_token_answers_the_user() {
    let (router, tokens) = app(vec![conta("u1", RoleName::Employee, AccountStatus::Active)]);

    let (status, body) = chamar(
        router,
        "/me",
        Some(&token(&tokens, "u1", RoleName::Employee)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, serde_json::json!({ "id": "u1", "role": "employee" }));
}

#[tokio::test]
async fn a_suspended_account_is_401_with_the_nest_message() {
    let (router, tokens) = app(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Suspended,
    )]);

    let (status, body) = chamar(
        router,
        "/me",
        Some(&token(&tokens, "u1", RoleName::Employee)),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body, serde_json::json!({ "message": "Conta suspensa" }));
}

#[tokio::test]
async fn a_deleted_account_is_401_with_the_nest_message() {
    let (router, tokens) = app(vec![conta(
        "u1",
        RoleName::Employee,
        AccountStatus::Deleted,
    )]);

    let (status, body) = chamar(
        router,
        "/me",
        Some(&token(&tokens, "u1", RoleName::Employee)),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body, serde_json::json!({ "message": "Conta removida" }));
}

#[tokio::test]
async fn a_user_that_no_longer_exists_is_401() {
    let (router, tokens) = app(Vec::new());

    let (status, body) = chamar(
        router,
        "/me",
        Some(&token(&tokens, "fantasma", RoleName::Employee)),
    )
    .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Usuário não encontrado" })
    );
}

#[tokio::test]
async fn a_route_without_permission_needs_only_a_session() {
    let (router, tokens) = app(vec![conta("u1", RoleName::Pending, AccountStatus::Pending)]);

    let (status, _) = chamar(
        router,
        "/livre",
        Some(&token(&tokens, "u1", RoleName::Pending)),
    )
    .await;

    assert_eq!(
        status,
        StatusCode::OK,
        "conta pending entra, quem barra é a permissão"
    );
}

#[tokio::test]
async fn a_pending_role_is_403_with_the_guard_message() {
    let (router, tokens) = app(vec![conta("u1", RoleName::Pending, AccountStatus::Pending)]);

    let (status, body) = chamar(
        router,
        "/folha",
        Some(&token(&tokens, "u1", RoleName::Pending)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body,
        serde_json::json!({
            "message": "Seu cargo ainda não foi atribuído. Aguarde aprovação de um administrador."
        })
    );
}

#[tokio::test]
async fn a_role_without_the_permission_is_403_listing_what_the_route_asked_for() {
    let (router, tokens) = app(vec![conta("u1", RoleName::Employee, AccountStatus::Active)]);

    let (status, body) = chamar(
        router,
        "/folha",
        Some(&token(&tokens, "u1", RoleName::Employee)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body,
        serde_json::json!({ "message": "Sem permissão: view:payroll" })
    );
}

#[tokio::test]
async fn the_owner_passes_a_route_that_asks_for_a_permission() {
    let (router, tokens) = app(vec![conta("dono", RoleName::Owner, AccountStatus::Active)]);

    let (status, _) = chamar(
        router,
        "/folha",
        Some(&token(&tokens, "dono", RoleName::Owner)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}
