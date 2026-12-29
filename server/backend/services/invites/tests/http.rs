//! As rotas de convite, exercitadas por HTTP de verdade contra um `Router`.
//!
//! O repositório é de mentira, com estado: o teste precisa ver o código gerado, a
//! revogação e o que a limpeza apagou. A sessão é real (token HS256 assinado), para
//! as três recusas de autorização passarem pelo mesmo caminho de produção.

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
    Account, AccountStatus, AuditEntry, CurrentSession, InviteRecord, InviteRepository,
    InviteStats, InviteStoreError, InviteUser, LoginHistoryEntry, NewUser, RoleName, User,
    UserProfile, UserRepository, UserStoreError,
};
use monitorboard_invites::{InvitesService, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, InviteStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";

/// Convites em memória.
#[derive(Default)]
struct Convites {
    guardados: Mutex<Vec<InviteRecord>>,
}

impl Convites {
    fn com(convites: Vec<InviteRecord>) -> Arc<Self> {
        Arc::new(Self {
            guardados: Mutex::new(convites),
        })
    }
}

impl InviteRepository for Convites {
    fn list(&self) -> Resposta<Vec<InviteRecord>> {
        let guardados = self.guardados.lock().unwrap().clone();

        Box::pin(async move { Ok(guardados) })
    }

    fn find(&self, code: &str) -> Resposta<Option<InviteRecord>> {
        let code = code.to_owned();
        let guardados = self.guardados.lock().unwrap().clone();

        Box::pin(async move { Ok(guardados.into_iter().find(|convite| convite.code == code)) })
    }

    fn create(
        &self,
        code: &str,
        expires_at: OffsetDateTime,
        note: Option<&str>,
        created_by: &str,
        now: OffsetDateTime,
    ) -> Resposta<()> {
        let code = code.to_owned();
        let note = note.map(str::to_owned);
        let created_by = created_by.to_owned();
        let mut guardados = self.guardados.lock().unwrap();

        guardados.push(InviteRecord {
            code,
            expires_at,
            used_at: None,
            revoked_at: None,
            note,
            created_at: Some(now),
            created_by: Some(InviteUser {
                id: created_by,
                name: "Admin".to_owned(),
                email: "admin@teste.local".to_owned(),
            }),
            used_by: None,
        });

        Box::pin(async { Ok(()) })
    }

    fn revoke(&self, code: &str, _revoked_by: &str, now: OffsetDateTime) -> Resposta<bool> {
        let code = code.to_owned();
        let mut guardados = self.guardados.lock().unwrap();

        let Some(convite) = guardados.iter_mut().find(|convite| convite.code == code) else {
            return Box::pin(async { Ok(false) });
        };

        if convite.used_at.is_some() || convite.revoked_at.is_some() {
            return Box::pin(async { Ok(false) });
        }

        convite.revoked_at = Some(now);

        Box::pin(async { Ok(true) })
    }

    fn revoke_all(&self, _revoked_by: &str, now: OffsetDateTime) -> Resposta<u64> {
        let mut guardados = self.guardados.lock().unwrap();
        let mut quantos = 0;

        for convite in guardados.iter_mut() {
            if convite.used_at.is_none() && convite.revoked_at.is_none() && convite.expires_at > now
            {
                convite.revoked_at = Some(now);
                quantos += 1;
            }
        }

        Box::pin(async move { Ok(quantos) })
    }

    fn cleanup(&self, now: OffsetDateTime) -> Resposta<u64> {
        let mut guardados = self.guardados.lock().unwrap();
        let antes = guardados.len();

        guardados.retain(|convite| {
            convite.used_at.is_some() || convite.revoked_at.is_some() || convite.expires_at >= now
        });

        let removidos = u64::try_from(antes - guardados.len()).unwrap_or_default();

        Box::pin(async move { Ok(removidos) })
    }

    fn stats(&self, now: OffsetDateTime) -> Resposta<InviteStats> {
        let guardados = self.guardados.lock().unwrap();

        let mut stats = InviteStats {
            total: i64::try_from(guardados.len()).unwrap_or(i64::MAX),
            ..InviteStats::default()
        };

        for convite in guardados.iter() {
            match convite.status(now) {
                monitorboard_domain::InviteStatus::Active => stats.active += 1,
                monitorboard_domain::InviteStatus::Used => stats.used += 1,
                monitorboard_domain::InviteStatus::Revoked => stats.revoked += 1,
                monitorboard_domain::InviteStatus::Expired => stats.expired += 1,
            }
        }

        Box::pin(async move { Ok(stats) })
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
    ) -> Pin<
        Box<
            dyn Future<Output = Result<Option<monitorboard_domain::Invite>, UserStoreError>>
                + Send
                + '_,
        >,
    > {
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

fn convite(code: &str, expires_at: OffsetDateTime, used: bool, revoked: bool) -> InviteRecord {
    InviteRecord {
        code: code.to_owned(),
        expires_at,
        used_at: used.then(OffsetDateTime::now_utc),
        revoked_at: revoked.then(OffsetDateTime::now_utc),
        note: None,
        created_at: Some(OffsetDateTime::now_utc()),
        created_by: Some(InviteUser {
            id: ADMIN.to_owned(),
            name: "Admin".to_owned(),
            email: "admin@teste.local".to_owned(),
        }),
        used_by: None,
    }
}

fn app(convites: Arc<Convites>) -> (Router, Arc<AccessTokens>) {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );

    let contas: Arc<dyn UserRepository> = Arc::new(Contas {
        contas: vec![
            conta(ADMIN, RoleName::Admin),
            conta(FUNCIONARIA, RoleName::Employee),
        ],
    });

    let service = InvitesService::new(convites)
        .with_authenticator(Authenticator::new(Arc::clone(&tokens), contas));

    (router(service), tokens)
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
async fn generate_answers_201_with_the_code_and_the_expiry() {
    let (app, tokens) = app(Convites::com(Vec::new()));

    let (status, body) = chamar(
        app,
        "POST",
        "/invites",
        Some(serde_json::json!({ "expiresInHours": 48, "note": "turma de janeiro" })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let code = body["data"]["code"].as_str().unwrap();
    assert_eq!(code.len(), 9);
    assert_eq!(code.as_bytes()[4], b'-');
    assert_eq!(body["data"]["note"], serde_json::json!("turma de janeiro"));
    assert!(body["data"]["expiresAt"].as_str().unwrap().ends_with('Z'));
}

#[tokio::test]
async fn list_answers_the_status_of_each_code() {
    let agora = OffsetDateTime::now_utc();
    let (app, tokens) = app(Convites::com(vec![
        convite("AAAA-1111", agora + time::Duration::hours(5), false, false),
        convite("BBBB-2222", agora + time::Duration::hours(5), true, false),
        convite("CCCC-3333", agora + time::Duration::hours(5), false, true),
        convite("DDDD-4444", agora - time::Duration::hours(5), false, false),
    ]));

    let (status, body) = chamar(app, "GET", "/invites", None, Some(&token(&tokens, ADMIN))).await;

    assert_eq!(status, StatusCode::OK);
    let lista = body["data"].as_array().unwrap();
    assert_eq!(lista.len(), 4);

    let status_de = |code: &str| {
        lista
            .iter()
            .find(|item| item["code"] == serde_json::json!(code))
            .unwrap()["status"]
            .clone()
    };

    assert_eq!(status_de("AAAA-1111"), serde_json::json!("active"));
    assert_eq!(status_de("BBBB-2222"), serde_json::json!("used"));
    assert_eq!(status_de("CCCC-3333"), serde_json::json!("revoked"));
    assert_eq!(status_de("DDDD-4444"), serde_json::json!("expired"));
}

#[tokio::test]
async fn stats_count_the_same_codes_the_list_shows() {
    let agora = OffsetDateTime::now_utc();
    let (app, tokens) = app(Convites::com(vec![
        convite("AAAA-1111", agora + time::Duration::hours(5), false, false),
        convite("BBBB-2222", agora + time::Duration::hours(5), true, false),
        convite("CCCC-3333", agora - time::Duration::hours(5), false, false),
    ]));

    let (status, body) = chamar(
        app,
        "GET",
        "/invites/stats",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["total"], serde_json::json!(3));
    assert_eq!(body["data"]["active"], serde_json::json!(1));
    assert_eq!(body["data"]["used"], serde_json::json!(1));
    assert_eq!(body["data"]["revoked"], serde_json::json!(0));
    assert_eq!(body["data"]["expired"], serde_json::json!(1));
}

#[tokio::test]
async fn find_answers_404_for_an_unknown_code() {
    let (app, tokens) = app(Convites::com(Vec::new()));

    let (status, body) = chamar(
        app,
        "GET",
        "/invites/ZZZZ-9999",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Código de convite não encontrado")
    );
}

#[tokio::test]
async fn revoke_answers_the_message_and_refuses_a_used_code() {
    let agora = OffsetDateTime::now_utc();
    let (app, tokens) = app(Convites::com(vec![
        convite("AAAA-1111", agora + time::Duration::hours(5), false, false),
        convite("BBBB-2222", agora + time::Duration::hours(5), true, false),
    ]));
    let autorizacao = token(&tokens, ADMIN);

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        "/invites/revoke",
        Some(serde_json::json!({ "code": "aaaa-1111" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Código AAAA-1111 revogado com sucesso")
    );

    let (status, body) = chamar(
        app,
        "DELETE",
        "/invites/revoke",
        Some(serde_json::json!({ "code": "BBBB-2222" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Código já foi utilizado e não pode ser revogado")
    );
}

#[tokio::test]
async fn cleanup_removes_only_the_expired_untouched() {
    let agora = OffsetDateTime::now_utc();
    let convites = Convites::com(vec![
        convite("AAAA-1111", agora + time::Duration::hours(5), false, false),
        convite("BBBB-2222", agora - time::Duration::hours(5), false, false),
        convite("CCCC-3333", agora - time::Duration::hours(5), true, false),
    ]);
    let (app, tokens) = app(Arc::clone(&convites));

    let (status, body) = chamar(
        app,
        "DELETE",
        "/invites/cleanup",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("1 código(s) expirado(s) removido(s)")
    );

    let restantes: Vec<String> = convites
        .guardados
        .lock()
        .unwrap()
        .iter()
        .map(|convite| convite.code.clone())
        .collect();

    assert_eq!(
        restantes,
        vec!["AAAA-1111".to_owned(), "CCCC-3333".to_owned()]
    );
}

#[tokio::test]
async fn an_employee_is_403_and_a_request_without_a_session_is_401() {
    let (app, tokens) = app(Convites::com(Vec::new()));

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/invites",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Cargo sem permissão para este recurso")
    );

    let (status, _) = chamar(app, "GET", "/invites", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_code_in_the_wrong_format_is_400_with_the_schema_message() {
    let (app, tokens) = app(Convites::com(Vec::new()));

    let (status, body) = chamar(
        app,
        "DELETE",
        "/invites/revoke",
        Some(serde_json::json!({ "code": "ABC-123" })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Formato inválido. Esperado: ABCD-1234")
    );
}
