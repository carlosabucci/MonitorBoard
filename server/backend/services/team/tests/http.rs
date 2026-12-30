//! As rotas do time, exercitadas por HTTP de verdade contra um `Router`.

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
    Account, AccountStatus, AuditEntry, CommentAuthor, CurrentSession, Invite, LoginHistoryEntry,
    NewPersonComment, NewUser, PersonComment, Presence, RoleName, TeamMember, TeamRepository,
    TeamStats, TeamStoreError, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_team::{TeamService, TeamState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, TeamStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const AUSENTE: &str = "99999999-9999-4999-8999-999999999999";

/// O time em memória.
struct Equipe {
    membros: Mutex<Vec<TeamMember>>,
    comentarios: Mutex<Vec<PersonComment>>,
    presenca: Mutex<Vec<(String, Presence)>>,
}

impl Equipe {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            membros: Mutex::new(vec![membro(DONO, "Ana Ribeiro", "owner", Presence::Online)]),
            comentarios: Mutex::new(Vec::new()),
            presenca: Mutex::new(Vec::new()),
        })
    }
}

impl TeamRepository for Equipe {
    fn members(&self) -> Resposta<Vec<TeamMember>> {
        let membros = self.membros.lock().unwrap().clone();

        Box::pin(async move { Ok(membros) })
    }

    fn stats(&self) -> Resposta<TeamStats> {
        let membros = self.membros.lock().unwrap().clone();

        Box::pin(async move {
            Ok(TeamStats {
                total: i64::try_from(membros.len()).unwrap_or_default(),
                online: membros
                    .iter()
                    .filter(|m| m.status == Presence::Online)
                    .count()
                    .try_into()
                    .unwrap_or_default(),
                away: membros
                    .iter()
                    .filter(|m| m.status == Presence::Away)
                    .count()
                    .try_into()
                    .unwrap_or_default(),
                offline: membros
                    .iter()
                    .filter(|m| m.status == Presence::Offline)
                    .count()
                    .try_into()
                    .unwrap_or_default(),
                pending: 0,
            })
        })
    }

    fn person_exists(&self, id: &str) -> Resposta<bool> {
        let existe = self
            .membros
            .lock()
            .unwrap()
            .iter()
            .any(|membro| membro.id == id);

        Box::pin(async move { Ok(existe) })
    }

    fn comments(&self, subject_id: &str) -> Resposta<Vec<PersonComment>> {
        let mut comentarios: Vec<PersonComment> = self
            .comentarios
            .lock()
            .unwrap()
            .iter()
            .filter(|c| c.id.starts_with(subject_id))
            .cloned()
            .collect();
        comentarios.sort_by_key(|c| std::cmp::Reverse(c.created_at));

        Box::pin(async move { Ok(comentarios) })
    }

    fn create_comment(
        &self,
        novo: NewPersonComment,
        now: OffsetDateTime,
    ) -> Resposta<PersonComment> {
        let comentario = PersonComment {
            id: format!("{}-{}", novo.subject_id, now.unix_timestamp_nanos()),
            body: novo.body,
            created_at: now,
            author: Some(CommentAuthor {
                id: novo.author_id,
                name: "Ana Ribeiro".to_owned(),
                initials: "AR".to_owned(),
                avatar_gradient: "linear-gradient(135deg,#6d5efc,#b18cff)".to_owned(),
                avatar_url: None,
            }),
        };

        self.comentarios.lock().unwrap().push(comentario.clone());

        Box::pin(async move { Ok(comentario) })
    }

    fn set_status(&self, id: &str, status: Presence) -> Resposta<()> {
        self.presenca.lock().unwrap().push((id.to_owned(), status));

        Box::pin(async { Ok(()) })
    }
}

fn membro(id: &str, nome: &str, cargo: &str, status: Presence) -> TeamMember {
    TeamMember {
        id: id.to_owned(),
        name: nome.to_owned(),
        initials: nome.chars().take(2).collect(),
        dept: "Engenharia".to_owned(),
        avatar_gradient: "linear-gradient(135deg,#6d5efc,#b18cff)".to_owned(),
        avatar_url: None,
        status,
        role_name: cargo.to_owned(),
        last_login_at: None,
        email: format!("{}@teste.local", nome.to_lowercase().replace(' ', ".")),
        created_at: time::macros::datetime!(2026-01-05 12:00 UTC),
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

fn app(equipe: Arc<Equipe>) -> (Router, Arc<AccessTokens>) {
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

    let estado = TeamState::new(
        TeamService::new(equipe),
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
async fn the_team_list_carries_the_role_label_and_colour() {
    let (app, tokens) = app(Equipe::novo());

    let (status, body) = chamar(app, "GET", "/team", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];

    assert_eq!(linha["name"], serde_json::json!("Ana Ribeiro"));
    assert_eq!(linha["status"], serde_json::json!("online"));
    // O rótulo e a cor saem do `ROLE_META`, não do banco.
    assert_eq!(linha["role"], serde_json::json!("Owner"));
    assert_eq!(linha["roleColor"], serde_json::json!("#5856d6"));
    assert_eq!(linha["roleBg"], serde_json::json!("#5856d61a"));
}

#[tokio::test]
async fn a_role_outside_the_list_falls_back_to_the_raw_name() {
    let equipe = Equipe::novo();
    equipe.membros.lock().unwrap().push(membro(
        FUNCIONARIA,
        "Bia Souza",
        "cargo_novo",
        Presence::Away,
    ));

    let (app, tokens) = app(equipe);
    let (status, body) = chamar(app, "GET", "/team", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][1];

    assert_eq!(linha["role"], serde_json::json!("cargo_novo"));
    assert_eq!(linha["roleColor"], serde_json::json!("var(--blue)"));
}

#[tokio::test]
async fn the_stats_count_each_presence() {
    let equipe = Equipe::novo();
    equipe.membros.lock().unwrap().push(membro(
        FUNCIONARIA,
        "Bia Souza",
        "employee",
        Presence::Away,
    ));

    let (app, tokens) = app(equipe);
    let (status, body) = chamar(app, "GET", "/team/stats", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["total"], serde_json::json!(2));
    assert_eq!(body["data"]["online"], serde_json::json!(1));
    assert_eq!(body["data"]["away"], serde_json::json!(1));
    assert_eq!(body["data"]["offline"], serde_json::json!(0));
}

#[tokio::test]
async fn a_comment_is_written_and_listed_newest_first() {
    let (app, tokens) = app(Equipe::novo());

    let (status, corpo) = chamar(
        app.clone(),
        "POST",
        &format!("/team/{DONO}/comments"),
        Some(serde_json::json!({ "body": "  Combinado para segunda.  " })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    // O texto é gravado sem os espaços das pontas.
    assert_eq!(
        corpo["data"]["body"],
        serde_json::json!("Combinado para segunda.")
    );
    assert_eq!(corpo["data"]["author"]["id"], serde_json::json!(ADMIN));

    let (status, lista) = chamar(
        app,
        "GET",
        &format!("/team/{DONO}/comments"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        lista["data"][0]["body"],
        serde_json::json!("Combinado para segunda.")
    );
}

#[tokio::test]
async fn a_person_who_does_not_exist_is_404() {
    let (app, tokens) = app(Equipe::novo());

    let (status, _corpo) = chamar(
        app,
        "GET",
        &format!("/team/{AUSENTE}/comments"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_empty_comment_is_refused() {
    let (app, tokens) = app(Equipe::novo());

    let (status, _corpo) = chamar(
        app,
        "POST",
        &format!("/team/{DONO}/comments"),
        Some(serde_json::json!({ "body": "   " })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_presence_is_updated_for_the_caller() {
    let equipe = Equipe::novo();
    let (app, tokens) = app(Arc::clone(&equipe));

    let (status, corpo) = chamar(
        app,
        "PATCH",
        "/team/status",
        Some(serde_json::json!({ "status": "away" })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(corpo["data"]["status"], serde_json::json!("away"));
    assert_eq!(corpo["data"]["id"], serde_json::json!(FUNCIONARIA));
    assert_eq!(
        equipe.presenca.lock().unwrap().as_slice(),
        [(FUNCIONARIA.to_owned(), Presence::Away)]
    );
}

#[tokio::test]
async fn a_presence_outside_the_list_is_refused() {
    let (app, tokens) = app(Equipe::novo());

    let (status, _corpo) = chamar(
        app,
        "PATCH",
        "/team/status",
        Some(serde_json::json!({ "status": "invisible" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn everything_needs_a_session() {
    let (app, _tokens) = app(Equipe::novo());

    let (status, _corpo) = chamar(app, "GET", "/team", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
