//! As rotas de OKR, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, CurrentSession, Invite, LoginHistoryEntry, NewOkr, NewUser,
    Okr, OkrChange, OkrRepository, OkrStoreError, RoleName, User, UserProfile, UserRepository,
    UserStoreError,
};
use monitorboard_okr::{OkrService, OkrState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, OkrStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const OKR: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/// OKRs em memória.
#[derive(Default)]
struct Okrs {
    linhas: Mutex<Vec<Okr>>,
}

impl Okrs {
    fn com(linhas: Vec<Okr>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
        })
    }
}

impl OkrRepository for Okrs {
    fn list(&self) -> Resposta<Vec<Okr>> {
        let mut linhas = self.linhas.lock().unwrap().clone();
        linhas.sort_by_key(|linha| std::cmp::Reverse(linha.progress));

        Box::pin(async move { Ok(linhas) })
    }

    fn find(&self, id: &str) -> Resposta<Option<Okr>> {
        let okr = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|okr| okr.id == id)
            .cloned();

        Box::pin(async move { Ok(okr) })
    }

    fn create(&self, novo: NewOkr, now: OffsetDateTime) -> Resposta<Okr> {
        let okr = Okr {
            id: OKR.to_owned(),
            title: novo.title,
            description: novo.description,
            progress: novo.progress,
            color_class: novo.color_class,
            quarter: novo.quarter,
            year: novo.year,
            project_id: novo.project_id,
            scope: novo.scope,
            created_at: now,
            updated_at: now,
        };

        self.linhas.lock().unwrap().push(okr.clone());

        Box::pin(async move { Ok(okr) })
    }

    fn update(&self, id: &str, change: OkrChange, now: OffsetDateTime) -> Resposta<Okr> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(okr) = linhas.iter_mut().find(|okr| okr.id == id) else {
            return Box::pin(async { Err(OkrStoreError::NotFound) });
        };

        if let Some(title) = change.title {
            okr.title = title;
        }
        if let Some(progress) = change.progress {
            okr.progress = progress;
        }
        if let Some(quarter) = change.quarter {
            okr.quarter = quarter;
        }
        okr.updated_at = now;

        let novo = okr.clone();

        Box::pin(async move { Ok(novo) })
    }

    fn delete(&self, id: &str) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        let antes = linhas.len();
        linhas.retain(|okr| okr.id != id);

        if linhas.len() == antes {
            return Box::pin(async { Err(OkrStoreError::NotFound) });
        }

        Box::pin(async { Ok(()) })
    }
}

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

fn okr_amostra(progresso: i32) -> Okr {
    Okr {
        id: OKR.to_owned(),
        title: "Crescer".to_owned(),
        description: Some("Objetivo".to_owned()),
        progress: progresso,
        color_class: "okr-blue".to_owned(),
        quarter: "Q4".to_owned(),
        year: 2026,
        project_id: None,
        scope: None,
        created_at: time::macros::datetime!(2026-12-01 12:00 UTC),
        updated_at: time::macros::datetime!(2026-12-02 12:00 UTC),
    }
}

fn app(okrs: Arc<Okrs>) -> (Router, Arc<AccessTokens>) {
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

    let estado = OkrState::new(
        OkrService::new(okrs),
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

async fn chamar(
    app: Router,
    metodo: &str,
    caminho: &str,
    corpo: Option<Value>,
    token: Option<&str>,
) -> (StatusCode, Value) {
    let mut request = Request::builder().method(metodo).uri(caminho);

    if corpo.is_some() {
        request = request.header(header::CONTENT_TYPE, "application/json");
    }
    if let Some(token) = token {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }

    let body = corpo.map_or_else(Body::empty, |valor| Body::from(valor.to_string()));
    let response = app.oneshot(request.body(body).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

#[tokio::test]
async fn the_list_answers_the_okr_fields() {
    let (app, tokens) = app(Okrs::com(vec![okr_amostra(40)]));

    let (status, body) = chamar(app, "GET", "/okr", None, Some(&token(&tokens, FUNCIONARIA))).await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];

    assert_eq!(linha["title"], serde_json::json!("Crescer"));
    assert_eq!(linha["progress"], serde_json::json!(40));
    assert_eq!(linha["colorClass"], serde_json::json!("okr-blue"));
    assert_eq!(linha["quarter"], serde_json::json!("Q4"));
    assert_eq!(
        linha["createdAt"],
        serde_json::json!("2026-12-01T12:00:00.000Z")
    );
}

#[tokio::test]
async fn the_detail_is_an_empty_object_when_the_okr_does_not_exist() {
    let (app, tokens) = app(Okrs::com(vec![okr_amostra(40)]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/okr/{OKR}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["id"], serde_json::json!(OKR));

    let (status, body) = chamar(
        app,
        "GET",
        "/okr/00000000-0000-4000-8000-0000000000aa",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!({}));
}

#[tokio::test]
async fn creating_needs_manage_projects_and_answers_201() {
    let okrs = Okrs::com(Vec::new());
    let (app, tokens) = app(Arc::clone(&okrs));

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/okr",
        Some(serde_json::json!({ "title": "Crescer" })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = chamar(
        app,
        "POST",
        "/okr",
        Some(serde_json::json!({ "title": "Crescer", "progress": 30 })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["progress"], serde_json::json!(30));
    assert_eq!(body["data"]["colorClass"], serde_json::json!("okr-blue"));
    assert_eq!(body["data"]["year"], serde_json::json!(2025));

    assert_eq!(okrs.linhas.lock().unwrap().len(), 1);
}

#[tokio::test]
async fn editing_a_gone_okr_is_404_and_a_bad_progress_is_400() {
    let (app, tokens) = app(Okrs::com(vec![okr_amostra(40)]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        "/okr/00000000-0000-4000-8000-0000000000aa",
        Some(serde_json::json!({ "progress": 50 })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("OKR não encontrado"));

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/okr/{OKR}"),
        Some(serde_json::json!({ "progress": 101 })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Progresso deve ficar entre 0 e 100")
    );

    let (status, body) = chamar(
        app,
        "PATCH",
        &format!("/okr/{OKR}"),
        Some(serde_json::json!({ "progress": 90, "quarter": "Q1" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["progress"], serde_json::json!(90));
    assert_eq!(body["data"]["quarter"], serde_json::json!("Q1"));
}

#[tokio::test]
async fn removing_answers_the_message_and_a_gone_okr_is_404() {
    let (app, tokens) = app(Okrs::com(vec![okr_amostra(40)]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/okr/{OKR}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["message"], serde_json::json!("OKR removido"));

    let (status, body) = chamar(
        app,
        "DELETE",
        &format!("/okr/{OKR}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("OKR não encontrado"));
}
