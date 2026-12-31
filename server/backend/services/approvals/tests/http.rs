//! As rotas da fila de aprovação, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_approvals::{ApprovalError, ApprovalService, ApprovalsState, router};
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, Approval, ApprovalKind, ApprovalQuery, ApprovalRepository,
    ApprovalStoreError, AuditEntry, CurrentSession, Decision, Invite, LoginHistoryEntry,
    NewApproval, NewUser, Requester, RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, ApprovalStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const PEDIDO: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/// A fila em memória, com a mesma regra de conflito do store.
struct Fila {
    pedidos: Mutex<Vec<Approval>>,
    decisoes: Mutex<usize>,
}

impl Fila {
    fn nova() -> Arc<Self> {
        Arc::new(Self {
            pedidos: Mutex::new(vec![pedido_pendente()]),
            decisoes: Mutex::new(0),
        })
    }
}

impl ApprovalRepository for Fila {
    fn list(&self, query: &ApprovalQuery) -> Resposta<Vec<Approval>> {
        let pedidos: Vec<Approval> = self
            .pedidos
            .lock()
            .unwrap()
            .iter()
            .filter(|pedido| {
                query.kind.is_none_or(|kind| pedido.kind == kind)
                    && query
                        .decision
                        .is_none_or(|estado| pedido.decision == estado)
                    && query
                        .requested_by
                        .as_ref()
                        .is_none_or(|quem| &pedido.requested_by_id == quem)
            })
            .cloned()
            .collect();

        Box::pin(async move { Ok(pedidos) })
    }

    fn create(&self, novo: NewApproval, now: OffsetDateTime) -> Resposta<Approval> {
        let pedido = Approval {
            id: format!("pedido-{}", now.unix_timestamp_nanos()),
            kind: novo.kind,
            subject_id: novo.subject_id,
            requested_by_id: novo.requested_by_id,
            decided_by_id: None,
            decision: Decision::Pendente,
            reason: None,
            decided_at: None,
            created_at: now,
            requester: None,
        };

        self.pedidos.lock().unwrap().push(pedido.clone());

        Box::pin(async move { Ok(pedido) })
    }

    fn find(&self, id: &str) -> Resposta<Approval> {
        let pedido = self
            .pedidos
            .lock()
            .unwrap()
            .iter()
            .find(|pedido| pedido.id == id)
            .cloned();

        Box::pin(async move { pedido.ok_or(ApprovalStoreError::NotFound) })
    }

    fn decide(
        &self,
        id: &str,
        decided_by_id: &str,
        decision: Decision,
        reason: Option<String>,
        now: OffsetDateTime,
    ) -> Resposta<Approval> {
        let mut pedidos = self.pedidos.lock().unwrap();

        let Some(pedido) = pedidos.iter_mut().find(|pedido| pedido.id == id) else {
            return Box::pin(async { Err(ApprovalStoreError::NotFound) });
        };

        // O store real decide com `UPDATE ... WHERE decision = 'pendente'`: quem chega
        // depois recebe conflito, e é isso que o teste precisa reproduzir.
        if pedido.decision != Decision::Pendente {
            return Box::pin(async { Err(ApprovalStoreError::Conflict) });
        }

        pedido.decision = decision;
        pedido.decided_by_id = Some(decided_by_id.to_owned());
        pedido.reason = reason;
        pedido.decided_at = Some(now);

        *self.decisoes.lock().unwrap() += 1;

        let decidido = pedido.clone();

        Box::pin(async move { Ok(decidido) })
    }
}

/// Um pedido de férias pendente, de outra pessoa.
fn pedido_pendente() -> Approval {
    Approval {
        id: PEDIDO.to_owned(),
        kind: ApprovalKind::Ferias,
        subject_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb".to_owned(),
        requested_by_id: ADMIN.to_owned(),
        decided_by_id: None,
        decision: Decision::Pendente,
        reason: None,
        decided_at: None,
        created_at: time::macros::datetime!(2026-12-28 12:00 UTC),
        requester: Some(Requester {
            id: ADMIN.to_owned(),
            name: "Rui Admin".to_owned(),
            initials: "RA".to_owned(),
        }),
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

fn app(fila: Arc<Fila>) -> (Router, Arc<AccessTokens>) {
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

    let estado = ApprovalsState::new(
        ApprovalService::new(fila),
        Authenticator::new(Arc::clone(&tokens), contas),
    );

    (router(estado), tokens)
}

/// O token de um cargo. O cargo vai na claims: é dele que sai a permissão.
fn token_como(tokens: &AccessTokens, user_id: &str, cargo: &str) -> String {
    tokens
        .sign(
            user_id,
            "quem@teste.local",
            cargo,
            OffsetDateTime::now_utc(),
        )
        .unwrap()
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
async fn a_feature_opens_a_request_and_it_shows_in_the_queue() {
    // O caminho ponta a ponta: a feature abre o pedido, a fila o lista pendente.
    let fila = Fila::nova();
    let servico = ApprovalService::new(Arc::clone(&fila) as Arc<dyn ApprovalRepository>);

    let pedido = servico
        .open(
            ApprovalKind::Despesa,
            "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
            FUNCIONARIA,
            OffsetDateTime::now_utc(),
        )
        .await
        .unwrap();

    assert_eq!(pedido.kind, ApprovalKind::Despesa);
    assert_eq!(pedido.decision, Decision::Pendente);
    assert_eq!(pedido.requested_by_id, FUNCIONARIA);

    let (app, tokens) = app(Arc::clone(&fila));
    let (status, corpo) = chamar(app, "GET", "/approvals", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let itens = corpo["data"]["items"].as_array().unwrap();
    assert!(
        itens
            .iter()
            .any(|item| item["id"] == serde_json::json!(pedido.id))
    );
}

#[tokio::test]
async fn a_request_without_an_origin_is_refused() {
    let servico = ApprovalService::new(Fila::nova());

    let erro = servico
        .open(
            ApprovalKind::Ferias,
            "  ",
            FUNCIONARIA,
            OffsetDateTime::now_utc(),
        )
        .await
        .unwrap_err();

    assert_eq!(
        erro,
        ApprovalError::Invalid("pedido sem registro de origem")
    );
}

#[tokio::test]
async fn anyone_sees_their_own_requests_with_mine() {
    let (app, tokens) = app(Fila::nova());

    // A funcionária não decide nada, mas vê os pedidos dela.
    let (status, corpo) = chamar(
        app,
        "GET",
        "/approvals?mine=true",
        None,
        Some(&token_como(&tokens, FUNCIONARIA, "employee")),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    // O pedido do seed é do ADMIN, então a lista dela sai vazia.
    assert_eq!(corpo["data"]["items"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn the_queue_lists_the_pending_requests() {
    let (app, tokens) = app(Fila::nova());

    let (status, body) = chamar(app, "GET", "/approvals", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["items"][0]["id"], serde_json::json!(PEDIDO));
    assert_eq!(
        body["data"]["items"][0]["kind"],
        serde_json::json!("ferias")
    );
    assert_eq!(
        body["data"]["items"][0]["decision"],
        serde_json::json!("pendente")
    );
    assert_eq!(
        body["data"]["items"][0]["requester"]["name"],
        serde_json::json!("Rui Admin")
    );
}

#[tokio::test]
async fn the_queue_is_closed_to_who_cannot_decide() {
    let (app, tokens) = app(Fila::nova());

    let (status, _corpo) = chamar(
        app,
        "GET",
        "/approvals",
        None,
        Some(&token_como(&tokens, FUNCIONARIA, "employee")),
    )
    .await;

    // A fila mostra pedido de outras pessoas: sem `manage:users` não se lista.
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn nobody_decides_their_own_request() {
    let (app, tokens) = app(Fila::nova());

    let (status, corpo) = chamar(
        app,
        "PATCH",
        &format!("/approvals/{PEDIDO}/decision"),
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        corpo["message"],
        serde_json::json!("Ninguém decide o próprio pedido")
    );
}

#[tokio::test]
async fn a_decision_is_recorded() {
    let fila = Fila::nova();
    let (app, tokens) = app(Arc::clone(&fila));

    let (status, corpo) = chamar(
        app,
        "PATCH",
        &format!("/approvals/{PEDIDO}/decision"),
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(corpo["data"]["decision"], serde_json::json!("aprovado"));
    assert_eq!(*fila.decisoes.lock().unwrap(), 1);
}

#[tokio::test]
async fn the_same_decision_twice_is_a_no_op() {
    let fila = Fila::nova();
    let (app, tokens) = app(Arc::clone(&fila));
    let caminho = format!("/approvals/{PEDIDO}/decision");

    let (primeira, _corpo) = chamar(
        app.clone(),
        "PATCH",
        &caminho,
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&token(&tokens, DONO)),
    )
    .await;
    let (segunda, corpo) = chamar(
        app,
        "PATCH",
        &caminho,
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(primeira, StatusCode::OK);
    assert_eq!(segunda, StatusCode::OK);
    assert_eq!(corpo["data"]["decision"], serde_json::json!("aprovado"));
    // Repetir não duplica efeito: a fila decidiu uma vez só.
    assert_eq!(*fila.decisoes.lock().unwrap(), 1);
}

#[tokio::test]
async fn a_different_decision_after_one_is_taken_conflicts() {
    let (app, tokens) = app(Fila::nova());
    let caminho = format!("/approvals/{PEDIDO}/decision");

    let (primeira, _corpo) = chamar(
        app.clone(),
        "PATCH",
        &caminho,
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&token(&tokens, DONO)),
    )
    .await;
    let (segunda, _corpo) = chamar(
        app,
        "PATCH",
        &caminho,
        Some(serde_json::json!({ "decision": "recusado", "reason": "Data já ocupada" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(primeira, StatusCode::OK);
    assert_eq!(segunda, StatusCode::CONFLICT);
}

#[tokio::test]
async fn a_refusal_without_a_reason_is_refused() {
    let fila = Fila::nova();
    let (app, tokens) = app(Arc::clone(&fila));

    let (status, corpo) = chamar(
        app,
        "PATCH",
        &format!("/approvals/{PEDIDO}/decision"),
        Some(serde_json::json!({ "decision": "recusado" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        corpo["message"],
        serde_json::json!("recusa precisa de motivo")
    );
    // Nada foi gravado.
    assert_eq!(*fila.decisoes.lock().unwrap(), 0);
}

#[tokio::test]
async fn an_unknown_request_is_404() {
    let (app, tokens) = app(Fila::nova());

    let (status, _corpo) = chamar(
        app,
        "PATCH",
        "/approvals/00000000-0000-4000-8000-0000000000cc/decision",
        Some(serde_json::json!({ "decision": "aprovado" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}
