//! As rotas de feedback, exercitadas por HTTP de verdade contra um `Router`.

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
    AccessEntry, AccessUser, Account, AccountStatus, AuditEntry, CurrentSession, EligibleUser,
    Feedback, FeedbackAuthor, FeedbackRepository, FeedbackStoreError, FeedbackView, GrantedEntry,
    GrantedUser, Invite, LoginHistoryEntry, NewFeedback, NewUser, RoleName, User, UserProfile,
    UserRepository, UserStoreError,
};
use monitorboard_feedback::{FeedbackService, FeedbackState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, FeedbackStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const PENDENTE: &str = "55555555-5555-4555-8555-555555555555";
const FEEDBACK: &str = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const FEEDBACK_FECHADO: &str = "cccccccc-cccc-4ccc-8ccc-cccccccccccd";
const CONCESSAO: &str = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

/// O feedback e a lista de acesso em memória.
struct Relatos {
    feedbacks: Mutex<Vec<Feedback>>,
    acessos: Mutex<Vec<AccessEntry>>,
    pessoas: Vec<AccessUser>,
}

impl Relatos {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            feedbacks: Mutex::new(vec![feedback_aberto(), feedback_fechado()]),
            acessos: Mutex::new(vec![concessao(FUNCIONARIA)]),
            pessoas: vec![
                pessoa(DONO, "Ana Owner", "owner"),
                pessoa(ADMIN, "Bruno Admin", "admin"),
                pessoa(FUNCIONARIA, "Carla Employee", "employee"),
            ],
        })
    }

    fn pessoa(&self, id: &str) -> AccessUser {
        self.pessoas
            .iter()
            .find(|pessoa| pessoa.id == id)
            .cloned()
            .unwrap_or_else(|| pessoa(id, "Quem", "employee"))
    }

    fn autor(&self, id: &str) -> FeedbackAuthor {
        let pessoa = self.pessoa(id);

        FeedbackAuthor {
            id: pessoa.id,
            name: pessoa.name,
            initials: pessoa.initials,
            avatar_gradient: pessoa.avatar_gradient,
        }
    }

    fn entrada(&self, user_id: &str) -> AccessEntry {
        let mut entrada = concessao(user_id);
        entrada.user = self.pessoa(user_id);

        entrada
    }
}

impl FeedbackRepository for Relatos {
    fn has_access(&self, user_id: &str) -> Resposta<bool> {
        let tem = self
            .acessos
            .lock()
            .unwrap()
            .iter()
            .any(|acesso| acesso.user_id == user_id);

        Box::pin(async move { Ok(tem) })
    }

    fn access_list(&self) -> Resposta<Vec<AccessEntry>> {
        let lista = self.acessos.lock().unwrap().clone();

        Box::pin(async move { Ok(lista) })
    }

    fn eligible_users(&self) -> Resposta<Vec<EligibleUser>> {
        let acessos = self.acessos.lock().unwrap().clone();
        let usuarios = self
            .pessoas
            .iter()
            .map(|pessoa| EligibleUser {
                has_access: acessos.iter().any(|acesso| acesso.user_id == pessoa.id),
                user: pessoa.clone(),
            })
            .collect();

        Box::pin(async move { Ok(usuarios) })
    }

    fn user_exists(&self, id: &str) -> Resposta<bool> {
        let existe = self.pessoas.iter().any(|pessoa| pessoa.id == id);

        Box::pin(async move { Ok(existe) })
    }

    fn find_access(&self, user_id: &str) -> Resposta<Option<AccessEntry>> {
        let entrada = self
            .acessos
            .lock()
            .unwrap()
            .iter()
            .find(|acesso| acesso.user_id == user_id)
            .cloned();

        Box::pin(async move { Ok(entrada) })
    }

    fn grant(
        &self,
        user_id: &str,
        granted_by: &str,
        now: OffsetDateTime,
    ) -> Resposta<GrantedEntry> {
        let pessoa = self.pessoa(user_id);
        let entrada = GrantedEntry {
            id: CONCESSAO.to_owned(),
            user_id: user_id.to_owned(),
            granted_by: granted_by.to_owned(),
            granted_at: now,
            user: GrantedUser {
                id: pessoa.id,
                name: pessoa.name,
                email: pessoa.email,
                initials: pessoa.initials,
                avatar_gradient: pessoa.avatar_gradient,
            },
        };

        self.acessos.lock().unwrap().push(self.entrada(user_id));

        Box::pin(async move { Ok(entrada) })
    }

    fn revoke(&self, user_id: &str) -> Resposta<()> {
        self.acessos
            .lock()
            .unwrap()
            .retain(|acesso| acesso.user_id != user_id);

        Box::pin(async { Ok(()) })
    }

    fn list(&self) -> Resposta<Vec<FeedbackView>> {
        let feedbacks = self.feedbacks.lock().unwrap().clone();
        let mut lista: Vec<FeedbackView> = feedbacks
            .into_iter()
            .map(|feedback| FeedbackView {
                author: self.autor(&feedback.author_id),
                feedback,
            })
            .collect();
        lista.sort_by(|esquerda, direita| {
            direita
                .feedback
                .created_at
                .cmp(&esquerda.feedback.created_at)
        });

        Box::pin(async move { Ok(lista) })
    }

    fn find(&self, id: &str) -> Resposta<Option<Feedback>> {
        let feedback = self
            .feedbacks
            .lock()
            .unwrap()
            .iter()
            .find(|feedback| feedback.id == id)
            .cloned();

        Box::pin(async move { Ok(feedback) })
    }

    fn create(&self, novo: NewFeedback, now: OffsetDateTime) -> Resposta<FeedbackView> {
        let feedback = Feedback {
            id: FEEDBACK.to_owned(),
            title: novo.title,
            description: novo.description,
            kind: novo.kind,
            status: "open".to_owned(),
            priority: novo.priority,
            author_id: novo.author_id,
            created_at: now,
            updated_at: now,
            resolved_at: None,
        };

        self.feedbacks.lock().unwrap().push(feedback.clone());

        let view = FeedbackView {
            author: self.autor(&feedback.author_id),
            feedback,
        };

        Box::pin(async move { Ok(view) })
    }

    fn update_status(&self, id: &str, status: &str, now: OffsetDateTime) -> Resposta<Feedback> {
        let mut feedbacks = self.feedbacks.lock().unwrap();
        let Some(feedback) = feedbacks.iter_mut().find(|feedback| feedback.id == id) else {
            return Box::pin(async { Err(FeedbackStoreError::NotFound) });
        };

        status.clone_into(&mut feedback.status);
        feedback.updated_at = now;
        feedback.resolved_at = (status == "resolved").then_some(now);
        let atualizado = feedback.clone();

        Box::pin(async move { Ok(atualizado) })
    }

    fn delete(&self, id: &str) -> Resposta<()> {
        self.feedbacks
            .lock()
            .unwrap()
            .retain(|feedback| feedback.id != id);

        Box::pin(async { Ok(()) })
    }
}

fn pessoa(id: &str, nome: &str, cargo: &str) -> AccessUser {
    AccessUser {
        id: id.to_owned(),
        name: nome.to_owned(),
        email: format!("{cargo}@teste.local"),
        initials: nome
            .split_whitespace()
            .map(|parte| parte.chars().next().unwrap_or('Q'))
            .collect(),
        role_name: cargo.to_owned(),
        avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
    }
}

fn concessao(user_id: &str) -> AccessEntry {
    AccessEntry {
        id: CONCESSAO.to_owned(),
        user_id: user_id.to_owned(),
        granted_by: DONO.to_owned(),
        granted_at: time::macros::datetime!(2026-12-20 12:00 UTC),
        user: pessoa(user_id, "Carla Employee", "employee"),
    }
}

fn feedback_aberto() -> Feedback {
    Feedback {
        id: FEEDBACK.to_owned(),
        title: "Botão torto".to_owned(),
        description: "O botão de salvar sai da tela em 1280px".to_owned(),
        kind: "bug_report".to_owned(),
        status: "open".to_owned(),
        priority: "high".to_owned(),
        author_id: FUNCIONARIA.to_owned(),
        created_at: time::macros::datetime!(2026-12-20 12:00 UTC),
        updated_at: time::macros::datetime!(2026-12-20 12:00 UTC),
        resolved_at: None,
    }
}

fn feedback_fechado() -> Feedback {
    Feedback {
        id: FEEDBACK_FECHADO.to_owned(),
        title: "Ideia de relatório".to_owned(),
        description: "Um relatório semanal por e-mail".to_owned(),
        kind: "suggestion".to_owned(),
        status: "closed".to_owned(),
        priority: "low".to_owned(),
        author_id: ADMIN.to_owned(),
        created_at: time::macros::datetime!(2026-12-19 12:00 UTC),
        updated_at: time::macros::datetime!(2026-12-19 12:00 UTC),
        resolved_at: None,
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

fn app(relatos: Arc<Relatos>) -> (Router, Arc<AccessTokens>) {
    let tokens = Arc::new(
        AccessTokens::new(TokenSettings::new(SEGREDO, Some("Inserth".to_owned()), None).unwrap())
            .unwrap(),
    );

    let contas: Arc<dyn UserRepository> = Arc::new(Contas {
        contas: vec![
            conta(DONO, RoleName::Owner),
            conta(ADMIN, RoleName::Admin),
            conta(FUNCIONARIA, RoleName::Employee),
            conta(PENDENTE, RoleName::Pending),
        ],
    });

    let estado = FeedbackState::new(
        FeedbackService::new(relatos),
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
async fn the_access_check_answers_the_owner_and_the_two_cases_of_the_list() {
    let (app, tokens) = app(Relatos::novo());

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/feedback/access/check",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"],
        serde_json::json!({ "hasAccess": true, "isOwner": true })
    );

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/feedback/access/check",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"],
        serde_json::json!({ "hasAccess": true, "isOwner": false })
    );

    let (status, body) = chamar(
        app,
        "GET",
        "/feedback/access/check",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"],
        serde_json::json!({ "hasAccess": false, "isOwner": false })
    );
}

#[tokio::test]
async fn the_access_list_and_the_eligible_users_are_the_owners() {
    let (app, tokens) = app(Relatos::novo());

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/feedback/access",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Apenas o owner pode realizar esta ação")
    );

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/feedback/access",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];
    assert_eq!(linha["userId"], serde_json::json!(FUNCIONARIA));
    assert_eq!(linha["grantedBy"], serde_json::json!(DONO));
    assert_eq!(
        linha["grantedAt"],
        serde_json::json!("2026-12-20T12:00:00.000Z")
    );
    assert_eq!(linha["user"]["roleName"], serde_json::json!("employee"));

    let (status, body) = chamar(
        app,
        "GET",
        "/feedback/access/users",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let elegiveis = body["data"].as_array().unwrap();
    assert_eq!(elegiveis.len(), 3);
    let carla = elegiveis
        .iter()
        .find(|pessoa| pessoa["id"] == serde_json::json!(FUNCIONARIA))
        .unwrap();
    assert_eq!(carla["hasAccess"], serde_json::json!(true));
    let bruno = elegiveis
        .iter()
        .find(|pessoa| pessoa["id"] == serde_json::json!(ADMIN))
        .unwrap();
    assert_eq!(bruno["hasAccess"], serde_json::json!(false));
}

#[tokio::test]
async fn granting_access_obeys_the_four_rules_of_the_owner() {
    let (app, tokens) = app(Relatos::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/feedback/access",
        Some(serde_json::json!({ "userId": ADMIN })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Apenas o owner pode realizar esta ação")
    );

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/feedback/access",
        Some(serde_json::json!({ "userId": DONO })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("O owner já tem acesso irrestrito")
    );

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/feedback/access",
        Some(serde_json::json!({ "userId": PENDENTE })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Usuário não encontrado"));

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/feedback/access",
        Some(serde_json::json!({ "userId": FUNCIONARIA })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["message"], serde_json::json!("Usuário já tem acesso"));

    let (status, body) = chamar(
        app,
        "POST",
        "/feedback/access",
        Some(serde_json::json!({ "userId": ADMIN })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["userId"], serde_json::json!(ADMIN));
    assert_eq!(body["data"]["grantedBy"], serde_json::json!(DONO));
    assert!(
        body["data"]["user"].get("roleName").is_none(),
        "a concessão devolve a pessoa sem o cargo, como no select do Nest"
    );
}

#[tokio::test]
async fn revoking_access_needs_the_owner_and_an_existing_grant() {
    let (app, tokens) = app(Relatos::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/feedback/access/{FUNCIONARIA}"),
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Apenas o owner pode realizar esta ação")
    );

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/feedback/access/{ADMIN}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Acesso não encontrado"));

    let (status, body) = chamar(
        app,
        "DELETE",
        &format!("/feedback/access/{FUNCIONARIA}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Acesso revogado com sucesso")
    );
}

#[tokio::test]
async fn the_list_is_the_privacy_border_of_the_module() {
    let (app, tokens) = app(Relatos::novo());

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/feedback",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Acesso restrito — solicite permissão ao owner")
    );

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/feedback",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let lista = body["data"].as_array().unwrap();
    assert_eq!(lista.len(), 2);
    assert_eq!(lista[0]["id"], serde_json::json!(FEEDBACK));
    assert_eq!(lista[0]["type"], serde_json::json!("bug_report"));
    assert_eq!(lista[0]["resolvedAt"], Value::Null);
    assert_eq!(
        lista[0]["author"]["name"],
        serde_json::json!("Carla Employee")
    );

    let (status, _) = chamar(app, "GET", "/feedback", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_new_feedback_needs_access_and_a_body_inside_the_schema() {
    let (app, tokens) = app(Relatos::novo());
    let autorizacao = token(&tokens, FUNCIONARIA);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/feedback",
        Some(serde_json::json!({
            "title": "Botão torto",
            "description": "O botão de salvar sai da tela",
            "type": "bug_report",
        })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Acesso restrito — solicite permissão ao owner")
    );

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/feedback",
        Some(serde_json::json!({
            "title": "ab",
            "description": "curto",
            "type": "elogio",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    let mensagem = body["message"].as_str().unwrap();
    assert!(
        mensagem.contains("title: precisa de pelo menos 3 caracteres"),
        "{mensagem}"
    );
    assert!(
        mensagem.contains("description: precisa de pelo menos 10 caracteres"),
        "{mensagem}"
    );
    assert!(mensagem.contains("type: valor inválido"), "{mensagem}");

    let (status, body) = chamar(
        app,
        "POST",
        "/feedback",
        Some(serde_json::json!({
            "title": "Botão torto",
            "description": "O botão de salvar sai da tela em 1280px",
            "type": "bug_report",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["status"], serde_json::json!("open"));
    assert_eq!(body["data"]["priority"], serde_json::json!("medium"));
    assert_eq!(body["data"]["authorId"], serde_json::json!(FUNCIONARIA));
    assert_eq!(body["data"]["resolvedAt"], Value::Null);
    assert_eq!(body["data"]["author"]["initials"], serde_json::json!("CE"));
}

#[tokio::test]
async fn the_status_changes_with_the_four_values_and_the_resolved_date() {
    let (app, tokens) = app(Relatos::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/feedback/{FEEDBACK}/status"),
        Some(serde_json::json!({ "status": "resolved" })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Apenas o owner pode realizar esta ação")
    );

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/feedback/{FEEDBACK}/status"),
        Some(serde_json::json!({ "status": "arquivado" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Status inválido. Use: open, in_progress, resolved, closed")
    );

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        "/feedback/00000000-0000-4000-8000-0000000000aa/status",
        Some(serde_json::json!({ "status": "resolved" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Feedback não encontrado")
    );

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/feedback/{FEEDBACK}/status"),
        Some(serde_json::json!({ "status": "resolved" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["status"], serde_json::json!("resolved"));
    assert!(
        body["data"]["resolvedAt"].is_string(),
        "resolvido carimba o resolvedAt"
    );

    let (status, body) = chamar(
        app,
        "PATCH",
        &format!("/feedback/{FEEDBACK}/status"),
        Some(serde_json::json!({ "status": "in_progress" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["resolvedAt"], Value::Null);
}

#[tokio::test]
async fn the_author_removes_only_the_open_one_and_the_owner_removes_any() {
    let (app, tokens) = app(Relatos::novo());

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        "/feedback/00000000-0000-4000-8000-0000000000aa",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Feedback não encontrado")
    );

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/feedback/{FEEDBACK}"),
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão para deletar este feedback")
    );

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/feedback/{FEEDBACK_FECHADO}"),
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão para deletar este feedback")
    );

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/feedback/{FEEDBACK}"),
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Feedback removido")
    );

    let (status, body) = chamar(
        app,
        "DELETE",
        &format!("/feedback/{FEEDBACK_FECHADO}"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Feedback removido")
    );
}
