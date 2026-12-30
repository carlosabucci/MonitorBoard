//! A rota de atividade, exercitada por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_activity::{ActivityService, ActivityState, router};
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, CurrentSession, Invite, LoginHistoryEntry, NewUser,
    RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_domain::{Activity, ActivityRepository, ActivityStoreError, ActivityUser};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;
type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, ActivityStoreError>> + Send>>;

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

/// Atividade em memória: guarda o limite que a rota pediu.
#[derive(Default)]
struct Atividades {
    linhas: Mutex<Vec<Activity>>,
    pedido: Mutex<Option<i64>>,
}

impl Atividades {
    fn com(linhas: Vec<Activity>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
            pedido: Mutex::new(None),
        })
    }
}

impl ActivityRepository for Atividades {
    fn list(&self, limit: i64) -> Resposta<Vec<Activity>> {
        *self.pedido.lock().unwrap() = Some(limit);
        let linhas = self.linhas.lock().unwrap().clone();

        Box::pin(async move { Ok(linhas) })
    }
}

fn linha(texto: &str, autor: bool) -> Activity {
    Activity {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb".to_owned(),
        text: texto.to_owned(),
        bold_parts: vec!["Aviso".to_owned()],
        dot_color: "var(--orange)".to_owned(),
        created_at: time::macros::datetime!(2026-12-30 11:55 UTC),
        user: autor.then(|| ActivityUser {
            id: DONO.to_owned(),
            name: "Quem Escreveu".to_owned(),
            initials: "QE".to_owned(),
            avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
        }),
    }
}

fn app(atividades: Arc<Atividades>) -> (Router, Arc<AccessTokens>) {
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

    let estado = ActivityState::new(
        ActivityService::new(atividades),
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
async fn the_feed_answers_the_fields_the_screen_reads() {
    let atividades = Atividades::com(vec![linha("publicou o comunicado {Aviso}", true)]);
    let (app, tokens) = app(Arc::clone(&atividades));

    let (status, body) = chamar(app, "/activity", Some(&token(&tokens, FUNCIONARIA))).await;

    assert_eq!(status, StatusCode::OK);
    let item = &body["data"][0];

    assert_eq!(
        item["text"],
        serde_json::json!("publicou o comunicado {Aviso}")
    );
    assert_eq!(item["boldParts"], serde_json::json!(["Aviso"]));
    assert_eq!(item["dotColor"], serde_json::json!("var(--orange)"));
    assert_eq!(item["user"]["name"], serde_json::json!("Quem Escreveu"));
    assert_eq!(
        item["user"]["avatarGradient"],
        serde_json::json!("linear-gradient(135deg,#0071e3,#5856d6)")
    );
    assert_eq!(
        item["createdAt"],
        serde_json::json!("2026-12-30T11:55:00.000Z")
    );
    assert!(
        item["time"].as_str().unwrap().starts_with("Há "),
        "o texto relativo vem pronto, como no Nest"
    );
    assert_eq!(
        *atividades.pedido.lock().unwrap(),
        Some(20),
        "sem limit na query, o default é 20"
    );
}

#[tokio::test]
async fn the_limit_goes_through_and_a_bad_one_is_400() {
    let atividades = Atividades::com(Vec::new());
    let (app, tokens) = app(Arc::clone(&atividades));
    let autorizacao = token(&tokens, DONO);

    let (status, _body) = chamar(app.clone(), "/activity?limit=5", Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(*atividades.pedido.lock().unwrap(), Some(5));

    let (status, body) = chamar(app, "/activity?limit=abc", Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("limit precisa ser um número inteiro")
    );
}

#[tokio::test]
async fn the_feed_without_session_is_401() {
    let (app, _tokens) = app(Atividades::com(Vec::new()));

    let (status, _body) = chamar(app, "/activity", None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
