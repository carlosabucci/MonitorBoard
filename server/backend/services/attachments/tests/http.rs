//! As rotas do anexo privado, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_attachments::{AttachmentsService, AttachmentsState, ObjectProbe, router};
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, Attachment, AttachmentRepository, AttachmentStoreError, AuditEntry,
    CurrentSession, Invite, LoginHistoryEntry, NewAttachment, NewUser, Purpose, RoleName, User,
    UserProfile, UserRepository, UserStoreError,
};
use monitorboard_objects::{ObjectStore, Probe, ProbeError};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, AttachmentStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const ANEXO: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/// O balde configurado como o emulador local.
fn balde() -> ObjectStore {
    ObjectStore::from_env(|nome| match nome {
        "S3_BUCKET" => Some("monitorboard-dev".to_owned()),
        "AWS_REGION" => Some("us-east-1".to_owned()),
        "AWS_ENDPOINT_URL" => Some("http://localhost:4566".to_owned()),
        "AWS_ACCESS_KEY_ID" | "AWS_SECRET_ACCESS_KEY" => Some("teste".to_owned()),
        _outro => None,
    })
    .unwrap()
    .unwrap()
}

/// O que o balde vai responder quando o serviço for conferir o objeto.
#[derive(Clone)]
struct Olho {
    resposta: Result<Probe, ProbeError>,
}

impl Olho {
    fn padrao() -> Arc<Self> {
        Arc::new(Self {
            resposta: Ok(Probe {
                byte_size: 4,
                primeiros: b"%PDF-1.7".to_vec(),
            }),
        })
    }

    fn com(resposta: Result<Probe, ProbeError>) -> Arc<Self> {
        Arc::new(Self { resposta })
    }
}

impl ObjectProbe for Olho {
    fn probe(
        &self,
        _url: String,
    ) -> Pin<Box<dyn Future<Output = Result<Probe, ProbeError>> + Send + '_>> {
        let resposta = self.resposta.clone();

        Box::pin(async move { resposta })
    }
}

/// Os anexos em memória.
struct Anexos {
    linhas: Mutex<Vec<Attachment>>,
}

impl Anexos {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(vec![pendente()]),
        })
    }
}

impl AttachmentRepository for Anexos {
    fn create(&self, novo: NewAttachment, now: OffsetDateTime) -> Resposta<Attachment> {
        let anexo = Attachment {
            id: ANEXO.to_owned(),
            owner_id: novo.owner_id,
            purpose: novo.purpose,
            key: novo.key,
            filename: novo.filename,
            content_type: novo.content_type,
            byte_size: novo.byte_size,
            sha256: None,
            created_at: now,
            completed_at: None,
            deleted_at: None,
        };

        self.linhas.lock().unwrap().push(anexo.clone());

        Box::pin(async move { Ok(anexo) })
    }

    fn find(&self, id: &str) -> Resposta<Attachment> {
        let anexo = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|anexo| anexo.id == id)
            .cloned();

        Box::pin(async move { anexo.ok_or(AttachmentStoreError::NotFound) })
    }

    fn complete(
        &self,
        id: &str,
        sha256: &str,
        byte_size: i64,
        now: OffsetDateTime,
    ) -> Resposta<Attachment> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(anexo) = linhas.iter_mut().find(|anexo| anexo.id == id) else {
            return Box::pin(async { Err(AttachmentStoreError::NotFound) });
        };

        if anexo.esta_completo() {
            return Box::pin(async { Err(AttachmentStoreError::Conflict) });
        }

        anexo.sha256 = Some(sha256.to_owned());
        anexo.byte_size = byte_size;
        anexo.completed_at = Some(now);

        let fechado = anexo.clone();

        Box::pin(async move { Ok(fechado) })
    }

    fn soft_delete(&self, id: &str, now: OffsetDateTime) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(anexo) = linhas.iter_mut().find(|anexo| anexo.id == id) else {
            return Box::pin(async { Err(AttachmentStoreError::NotFound) });
        };

        anexo.deleted_at = Some(now);

        Box::pin(async { Ok(()) })
    }
}

/// Um anexo pendente, do dono.
fn pendente() -> Attachment {
    Attachment {
        id: ANEXO.to_owned(),
        owner_id: DONO.to_owned(),
        purpose: Purpose::Recibo,
        key: "recibo/2026/12/pedaco".to_owned(),
        filename: "recibo.pdf".to_owned(),
        content_type: "application/pdf".to_owned(),
        byte_size: 4,
        sha256: None,
        created_at: time::macros::datetime!(2026-12-30 12:00 UTC),
        completed_at: None,
        deleted_at: None,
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

fn app(anexos: Arc<Anexos>) -> (Router, Arc<AccessTokens>) {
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

    let estado = AttachmentsState::new(
        AttachmentsService::new(anexos, Arc::new(balde()), Olho::padrao()),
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
/// O app com um leitor de balde específico.
fn app_com(anexos: Arc<Anexos>, olho: Arc<Olho>) -> (Router, Arc<AccessTokens>) {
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

    let estado = AttachmentsState::new(
        AttachmentsService::new(anexos, Arc::new(balde()), olho),
        Authenticator::new(Arc::clone(&tokens), contas),
    );

    (router(estado), tokens)
}

#[tokio::test]
async fn an_upload_url_is_signed_and_the_row_is_pending() {
    let (app, tokens) = app(Anexos::novo());

    let (status, corpo) = chamar(
        app,
        "POST",
        "/attachments/upload-url",
        Some(serde_json::json!({
            "purpose": "recibo",
            "contentType": "application/pdf",
            "byteSize": 4,
            "filename": "recibo.pdf",
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(corpo["data"]["attachmentId"], serde_json::json!(ANEXO));
    let url = corpo["data"]["uploadUrl"].as_str().unwrap();
    assert!(url.starts_with("http://localhost:4566/monitorboard-dev/recibo/"));
    assert!(url.contains("X-Amz-Signature="));
    assert!(corpo["data"]["expiresAt"].is_string());
}

#[tokio::test]
async fn the_type_and_the_size_are_checked_before_signing() {
    let (app, tokens) = app(Anexos::novo());

    let (tipo, _corpo) = chamar(
        app.clone(),
        "POST",
        "/attachments/upload-url",
        Some(serde_json::json!({
            "purpose": "avatar",
            "contentType": "application/pdf",
            "byteSize": 4,
            "filename": "curriculo.pdf",
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    let (tamanho, _corpo) = chamar(
        app,
        "POST",
        "/attachments/upload-url",
        Some(serde_json::json!({
            "purpose": "avatar",
            "contentType": "image/png",
            "byteSize": 3 * 1024 * 1024,
            "filename": "foto.png",
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(tipo, StatusCode::BAD_REQUEST);
    assert_eq!(tamanho, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_complete_checks_the_real_type_in_the_bucket() {
    let (app, tokens) = app(Anexos::novo());

    let (status, corpo) = chamar(
        app,
        "POST",
        &format!("/attachments/{ANEXO}/complete"),
        Some(serde_json::json!({
            "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(corpo["data"]["byteSize"], serde_json::json!(4));
    assert_eq!(
        corpo["data"]["contentType"],
        serde_json::json!("application/pdf")
    );
}

#[tokio::test]
async fn a_file_that_is_not_what_it_said_is_refused() {
    let anexos = Anexos::novo();
    let tokens_app = app_com(
        Arc::clone(&anexos),
        Olho::com(Ok(Probe {
            byte_size: 4,
            primeiros: b"GIF89a".to_vec(),
        })),
    );

    let (status, _corpo) = chamar(
        tokens_app.0,
        "POST",
        &format!("/attachments/{ANEXO}/complete"),
        Some(serde_json::json!({
            "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
        })),
        Some(&token(&tokens_app.1, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_hash_that_is_not_a_hash_is_refused() {
    let (app, tokens) = app(Anexos::novo());

    let (status, _corpo) = chamar(
        app,
        "POST",
        &format!("/attachments/{ANEXO}/complete"),
        Some(serde_json::json!({ "sha256": "abc" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn somebody_elses_attachment_is_forbidden() {
    let anexos = Anexos::novo();
    // Anexo já completado: a recusa é de dono, e não de "não existe".
    anexos.linhas.lock().unwrap()[0].completed_at = Some(OffsetDateTime::now_utc());

    let (app, tokens) = app(anexos);

    let (status, _corpo) = chamar(
        app,
        "GET",
        &format!("/attachments/{ANEXO}/url"),
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn the_owner_gets_a_reading_url() {
    let anexos = Anexos::novo();
    anexos.linhas.lock().unwrap()[0].completed_at = Some(OffsetDateTime::now_utc());

    let (app, tokens) = app(anexos);

    let (status, corpo) = chamar(
        app,
        "GET",
        &format!("/attachments/{ANEXO}/url"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert!(
        corpo["data"]["url"]
            .as_str()
            .unwrap()
            .contains("X-Amz-Signature=")
    );
}

#[tokio::test]
async fn the_owner_deletes_and_the_row_is_marked() {
    let anexos = Anexos::novo();
    let (app, tokens) = app(Arc::clone(&anexos));

    let (status, corpo) = chamar(
        app,
        "DELETE",
        &format!("/attachments/{ANEXO}"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        corpo["data"]["message"],
        serde_json::json!("Anexo removido")
    );
    assert!(anexos.linhas.lock().unwrap()[0].deleted_at.is_some());
}
