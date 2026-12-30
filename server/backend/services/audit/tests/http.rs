//! As rotas de auditoria, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_audit::{AuditService, AuditState, router};
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, CurrentSession, Invite, LoginHistoryEntry, NewUser,
    RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_domain::{
    AuditQuery, AuditRecord, AuditRepository, AuditStoreError, AuditSummary, AuditUser,
};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;
type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, AuditStoreError>> + Send>>;
type Paginado =
    Pin<Box<dyn Future<Output = Result<(Vec<AuditRecord>, i64), AuditStoreError>> + Send>>;

/// O que a rota pediu: filtro, limite e deslocamento.
type Pedido = (Option<String>, Option<String>, i64, i64);

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";

/// Contas em memória, o suficiente para o autenticador achar quem chama.
struct Contas {
    contas: Vec<Account>,
}

impl UserRepository for Contas {
    fn find_by_email(&self, _email: &str) -> Conta<Option<Account>> {
        Box::pin(async { Ok(None) })
    }

    fn find_by_id(&self, id: &str) -> Conta<Option<Account>> {
        let conta = self
            .contas
            .iter()
            .find(|conta| conta.user.id == id)
            .cloned();

        Box::pin(async move { Ok(conta) })
    }

    fn store_refresh_token(
        &self,
        _user_id: &str,
        _token: &str,
        _expires_at: Option<OffsetDateTime>,
    ) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn clear_refresh_token(&self, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn count_active_owners(&self) -> Conta<i64> {
        Box::pin(async { Ok(1) })
    }

    fn set_two_factor(&self, _user_id: &str, _secret: Option<&str>, _enabled: bool) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn find_sessions(
        &self,
        _user_id: &str,
    ) -> Pin<
        Box<
            dyn Future<
                    Output = Result<
                        Option<(CurrentSession, Vec<LoginHistoryEntry>)>,
                        UserStoreError,
                    >,
                > + Send
                + '_,
        >,
    > {
        Box::pin(async { Ok(None) })
    }

    fn find_profile(&self, _user_id: &str) -> Conta<Option<UserProfile>> {
        Box::pin(async { Ok(None) })
    }

    fn set_password(&self, _user_id: &str, _password_hash: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn record_login(
        &self,
        _user_id: &str,
        _refresh_hash: &str,
        _refresh_expires_at: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Conta<Option<String>> {
        Box::pin(async { Ok(None) })
    }

    fn record_failed_login(
        &self,
        _user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
        _lockout_minutes: i64,
    ) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn reset_failed_attempts(&self, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn end_session(&self, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn audit(&self, _entry: AuditEntry) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn delete_own_account(
        &self,
        _user_id: &str,
        _now: OffsetDateTime,
        _ip: Option<&str>,
    ) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn find_invite(
        &self,
        _code: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Invite>, UserStoreError>> + Send + '_>> {
        Box::pin(async { Ok(None) })
    }

    fn consume_invite(&self, _code: &str, _user_id: &str) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }

    fn create_user(&self, _draft: NewUser) -> Conta<()> {
        Box::pin(async { Ok(()) })
    }
}

fn conta(id: &str, role: RoleName) -> Account {
    Account {
        user: User {
            id: id.to_owned(),
            email: format!("{id}@teste.local"),
            name: "Quem Chama".to_owned(),
            initials: "QC".to_owned(),
            dept: "Engenharia".to_owned(),
            avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
            avatar_url: None,
            role,
            account_status: AccountStatus::Active,
            deleted_at: None,
        },
        password_hash: "irrelevante".to_owned(),
        refresh_token: None,
        refresh_token_exp: None,
        failed_login_count: 0,
        failed_login_reset_at: None,
        two_factor_enabled: false,
        two_factor_secret: None,
        last_login_ip: None,
    }
}

/// Trilha em memória.
#[derive(Default)]
struct Trilha {
    linhas: Mutex<Vec<AuditRecord>>,
    resumo: AuditSummary,
    pedido: Mutex<Option<Pedido>>,
}

impl Trilha {
    fn com(linhas: Vec<AuditRecord>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
            resumo: AuditSummary {
                total_last_week: 42,
                logins: 30,
                role_changes: 2,
                sensitive_actions: 10,
            },
            pedido: Mutex::new(None),
        })
    }
}

impl AuditRepository for Trilha {
    fn list(&self, query: &AuditQuery, limit: i64, offset: i64) -> Paginado {
        *self.pedido.lock().unwrap() =
            Some((query.user_id.clone(), query.action.clone(), limit, offset));

        let linhas = self.linhas.lock().unwrap().clone();
        let total = i64::try_from(linhas.len()).unwrap_or(i64::MAX);

        Box::pin(async move { Ok((linhas, total)) })
    }

    fn summary(&self, _since: OffsetDateTime) -> Resposta<AuditSummary> {
        let resumo = self.resumo;

        Box::pin(async move { Ok(resumo) })
    }
}

fn linha(acao: &str) -> AuditRecord {
    AuditRecord {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc".to_owned(),
        user_id: Some(DONO.to_owned()),
        action: acao.to_owned(),
        resource: Some("auth".to_owned()),
        resource_id: None,
        old_value: None,
        new_value: None,
        ip_address: Some("203.0.113.9".to_owned()),
        user_agent: None,
        metadata: None,
        created_at: time::macros::datetime!(2026-12-30 11:00 UTC),
        user: Some(AuditUser {
            id: DONO.to_owned(),
            name: "Quem Fez".to_owned(),
            email: "quem@teste.local".to_owned(),
            role_name: "owner".to_owned(),
        }),
    }
}

fn montar(trilha: Arc<Trilha>) -> (Router, Arc<AccessTokens>) {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );

    let contas: Arc<dyn UserRepository> = Arc::new(Contas {
        contas: vec![
            conta(DONO, RoleName::Owner),
            conta(ADMIN, RoleName::Admin),
            conta(FUNCIONARIA, RoleName::Employee),
        ],
    });

    let estado = AuditState::new(
        AuditService::new(trilha),
        Authenticator::new(Arc::clone(&tokens), contas),
    );

    (router(estado), tokens)
}

fn token(tokens: &AccessTokens, user_id: &str) -> String {
    tokens
        .sign(
            user_id,
            "quem@teste.local",
            "admin",
            OffsetDateTime::now_utc(),
        )
        .unwrap()
}

async fn chamar(app: Router, caminho: &str, token: Option<&str>) -> (StatusCode, Value) {
    let mut request = Request::builder().method("GET").uri(caminho);

    if let Some(token) = token {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }

    let response = app
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

#[tokio::test]
async fn the_list_answers_the_page_with_the_author_and_the_meta() {
    let trilha = Trilha::com(vec![linha("login")]);
    let (app, tokens) = montar(Arc::clone(&trilha));

    let (status, body) = chamar(app, "/audit", Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["data"][0]["action"],
        serde_json::json!("login")
    );
    assert_eq!(
        body["data"]["data"][0]["user"]["email"],
        serde_json::json!("quem@teste.local")
    );
    assert_eq!(body["data"]["meta"]["total"], serde_json::json!(1));
    assert_eq!(body["data"]["meta"]["page"], serde_json::json!(1));
    assert_eq!(
        body["data"]["meta"]["limit"],
        serde_json::json!(50),
        "o default da auditoria é 50, como no Nest"
    );

    assert_eq!(
        *trilha.pedido.lock().unwrap(),
        Some((None, None, 50, 0)),
        "sem filtro e na primeira página"
    );
}

#[tokio::test]
async fn the_filter_and_the_page_go_through() {
    let trilha = Trilha::com(vec![linha("login")]);
    let (app, tokens) = montar(Arc::clone(&trilha));

    let (status, _body) = chamar(
        app,
        &format!("/audit?page=3&limit=10&userId={DONO}&action=login"),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        *trilha.pedido.lock().unwrap(),
        Some((Some(DONO.to_owned()), Some("login".to_owned()), 10, 20))
    );
}

#[tokio::test]
async fn the_summary_answers_the_four_numbers() {
    let (app, tokens) = montar(Trilha::com(Vec::new()));

    let (status, body) = chamar(app, "/audit/summary", Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["totalLastWeek"], serde_json::json!(42));
    assert_eq!(body["data"]["logins"], serde_json::json!(30));
    assert_eq!(body["data"]["roleChanges"], serde_json::json!(2));
    assert_eq!(body["data"]["sensitiveActions"], serde_json::json!(10));
}

#[tokio::test]
async fn without_view_audit_logs_the_two_routes_are_403_and_a_bad_page_is_400() {
    let (app, tokens) = montar(Trilha::com(vec![linha("login")]));

    let (status, _body) = chamar(app.clone(), "/audit", Some(&token(&tokens, FUNCIONARIA))).await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, _body) = chamar(
        app.clone(),
        "/audit/summary",
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = chamar(app.clone(), "/audit?page=abc", Some(&token(&tokens, DONO))).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("page precisa ser um número inteiro")
    );

    let (status, _body) = chamar(app, "/audit", None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
