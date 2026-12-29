//! As rotas de notificações, exercitadas por HTTP de verdade contra um `Router`.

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
    Account, AccountStatus, AuditEntry, CurrentSession, Invite, LoginHistoryEntry, NewUser,
    Notification, NotificationRepository, NotificationStoreError, RoleName, User, UserProfile,
    UserRepository, UserStoreError,
};
use monitorboard_notifications::{NotificationService, NotificationsState, relative_time, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, NotificationStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const AVISO_DONO: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const AVISO_DA_FUNCIONARIA: &str = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/// As notificações em memória.
struct Avisos {
    avisos: Mutex<Vec<Notification>>,
}

impl Avisos {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            avisos: Mutex::new(vec![
                aviso(AVISO_DONO, DONO),
                aviso(AVISO_DA_FUNCIONARIA, FUNCIONARIA),
            ]),
        })
    }
}

impl NotificationRepository for Avisos {
    fn list(&self, user_id: &str) -> Resposta<Vec<Notification>> {
        let mut meus: Vec<Notification> = self
            .avisos
            .lock()
            .unwrap()
            .iter()
            .filter(|aviso| aviso.user_id == user_id)
            .cloned()
            .collect();
        meus.sort_by_key(|aviso| std::cmp::Reverse(aviso.created_at));

        Box::pin(async move { Ok(meus) })
    }

    fn unread_count(&self, user_id: &str) -> Resposta<i64> {
        let total = self
            .avisos
            .lock()
            .unwrap()
            .iter()
            .filter(|aviso| aviso.user_id == user_id && aviso.read_at.is_none())
            .count();

        Box::pin(async move { Ok(i64::try_from(total).unwrap()) })
    }

    fn mark_read(&self, id: &str, user_id: &str, now: OffsetDateTime) -> Resposta<u64> {
        let mut avisos = self.avisos.lock().unwrap();
        let mut mudou = 0;

        for aviso in avisos
            .iter_mut()
            .filter(|aviso| aviso.id == id && aviso.user_id == user_id)
        {
            aviso.read_at = Some(now);
            aviso.is_new = false;
            mudou += 1;
        }

        Box::pin(async move { Ok(mudou) })
    }

    fn mark_all_read(&self, user_id: &str, now: OffsetDateTime) -> Resposta<u64> {
        let mut avisos = self.avisos.lock().unwrap();
        let mut mudou = 0;

        for aviso in avisos
            .iter_mut()
            .filter(|aviso| aviso.user_id == user_id && aviso.read_at.is_none())
        {
            aviso.read_at = Some(now);
            aviso.is_new = false;
            mudou += 1;
        }

        Box::pin(async move { Ok(mudou) })
    }
}

fn aviso(id: &str, user_id: &str) -> Notification {
    Notification {
        id: id.to_owned(),
        user_id: user_id.to_owned(),
        title: "Tarefa atribuída".to_owned(),
        body: "Você recebeu a tarefa do contrato".to_owned(),
        kind: "task".to_owned(),
        is_new: true,
        icon: "bell".to_owned(),
        icon_bg: "var(--blue-tint)".to_owned(),
        icon_color: "var(--blue)".to_owned(),
        read_at: None,
        link: Some("/tarefas".to_owned()),
        calendar_event_id: None,
        created_at: time::macros::datetime!(2026-12-20 12:00 UTC),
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

fn app(avisos: Arc<Avisos>) -> (Router, Arc<AccessTokens>) {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );

    let contas: Arc<dyn UserRepository> = Arc::new(Contas {
        contas: vec![
            conta(DONO, RoleName::Owner),
            conta(FUNCIONARIA, RoleName::Employee),
        ],
    });

    let estado = NotificationsState::new(
        NotificationService::new(avisos),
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
    token: Option<&str>,
) -> (StatusCode, Value) {
    let mut request = Request::builder().method(metodo).uri(caminho);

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
async fn the_list_is_only_the_notifications_of_the_caller() {
    let (app, tokens) = app(Avisos::novo());

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/notifications",
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let lista = body["data"].as_array().unwrap();
    assert_eq!(lista.len(), 1);
    assert_eq!(lista[0]["id"], serde_json::json!(AVISO_DONO));
    assert_eq!(lista[0]["type"], serde_json::json!("task"));
    assert_eq!(lista[0]["isNew"], serde_json::json!(true));
    assert_eq!(lista[0]["readAt"], Value::Null);
    assert!(
        lista[0]["time"].as_str().unwrap().starts_with("Há "),
        "o texto relativo vem no fim da resposta"
    );

    let (status, body) = chamar(
        app,
        "GET",
        "/notifications",
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"][0]["id"],
        serde_json::json!(AVISO_DA_FUNCIONARIA)
    );
}

#[tokio::test]
async fn the_unread_count_and_the_two_marks() {
    let (app, tokens) = app(Avisos::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/notifications/unread-count",
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!({ "count": 1 }));

    // Notificação de outra pessoa: o Nest devolve `count: 0`, não 404.
    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/notifications/{AVISO_DA_FUNCIONARIA}/read"),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!({ "count": 0 }));

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/notifications/{AVISO_DONO}/read"),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!({ "count": 1 }));

    let (_, body) = chamar(
        app.clone(),
        "GET",
        "/notifications/unread-count",
        Some(&autorizacao),
    )
    .await;

    assert_eq!(body["data"], serde_json::json!({ "count": 0 }));

    let (status, body) = chamar(app, "PATCH", "/notifications/read-all", Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Todas as notificações marcadas como lidas")
    );
}

#[tokio::test]
async fn the_read_all_respects_the_recipient() {
    let avisos = Avisos::novo();
    let (app, tokens) = app(Arc::clone(&avisos));

    let (status, _) = chamar(
        app.clone(),
        "PATCH",
        "/notifications/read-all",
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    let da_funcionaria = avisos
        .avisos
        .lock()
        .unwrap()
        .iter()
        .find(|aviso| aviso.id == AVISO_DA_FUNCIONARIA)
        .cloned()
        .unwrap();

    assert!(
        da_funcionaria.read_at.is_none() && da_funcionaria.is_new,
        "a notificação da outra pessoa continua não lida"
    );

    let (status, _) = chamar(app, "GET", "/notifications", None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[test]
fn the_relative_time_uses_the_cuts_of_the_nest() {
    let agora = time::macros::datetime!(2026-12-20 12:00 UTC);
    let em = |minutos: i64| agora - time::Duration::minutes(minutos);

    assert_eq!(relative_time(agora, em(0)), "Há 0 min");
    assert_eq!(relative_time(agora, em(5)), "Há 5 min");
    assert_eq!(relative_time(agora, em(59)), "Há 59 min");
    assert_eq!(relative_time(agora, em(60)), "Há 1h");
    assert_eq!(relative_time(agora, em(60 * 23)), "Há 23h");
    assert_eq!(relative_time(agora, em(60 * 24)), "Ontem");
    assert_eq!(relative_time(agora, em(60 * 47)), "Ontem");
    assert_eq!(relative_time(agora, em(60 * 48)), "Há 2 dias");
}
