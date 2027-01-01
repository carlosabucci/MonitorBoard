//! As rotas de mensagem, exercitadas por HTTP de verdade contra um `Router`.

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
    RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_domain::{
    Message, MessageRecipient, MessageRepository, MessageSender, MessageStoreError, MessageView,
    NewMessage,
};
use monitorboard_messages::{MessageService, MessagesState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, MessageStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const MENSAGEM: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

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

/// Mensagens em memória, o suficiente para as rotas.
#[derive(Default)]
struct Mensagens {
    linhas: Mutex<Vec<MessageView>>,
    destinatario_existe: bool,
    /// A última janela pedida pela caixa: `(limit, offset)`.
    janela: Mutex<Option<(i64, i64)>>,
}

impl Mensagens {
    fn com(linhas: Vec<MessageView>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
            destinatario_existe: true,
            janela: Mutex::new(None),
        })
    }

    fn sem_destinatario() -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(Vec::new()),
            destinatario_existe: false,
            janela: Mutex::new(None),
        })
    }
}

impl MessageRepository for Mensagens {
    fn inbox(&self, user_id: &str, limit: i64, offset: i64) -> Resposta<Vec<MessageView>> {
        *self.janela.lock().unwrap() = Some((limit, offset));

        let linhas = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|view| {
                (view.message.recipient_id.as_deref() == Some(user_id)
                    && view.message.deleted_at.is_none())
                    || (view.message.is_broadcast
                        && view.message.deleted_at.is_none()
                        && view.message.sender_id != user_id)
            })
            .cloned()
            .collect();

        Box::pin(async move { Ok(linhas) })
    }

    fn sent(&self, user_id: &str) -> Resposta<Vec<MessageView>> {
        let linhas = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|view| view.message.sender_id == user_id && !view.message.sender_deleted)
            .cloned()
            .collect();

        Box::pin(async move { Ok(linhas) })
    }

    fn unread_count(&self, user_id: &str) -> Resposta<i64> {
        let total = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|view| {
                (view.message.recipient_id.as_deref() == Some(user_id) || view.message.is_broadcast)
                    && view.message.read_at.is_none()
            })
            .count();

        #[allow(clippy::cast_possible_wrap)]
        Box::pin(async move { Ok(total as i64) })
    }

    fn find(&self, id: &str) -> Resposta<Option<MessageView>> {
        let linha = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|view| view.message.id == id)
            .cloned();

        Box::pin(async move { Ok(linha) })
    }

    fn user_exists(&self, _user_id: &str) -> Resposta<bool> {
        let existe = self.destinatario_existe;

        Box::pin(async move { Ok(existe) })
    }

    fn create(&self, novo: NewMessage, now: OffsetDateTime) -> Resposta<MessageView> {
        let view = MessageView {
            message: Message {
                id: MENSAGEM.to_owned(),
                subject: novo.subject,
                body: novo.body,
                sender_id: novo.sender_id.clone(),
                recipient_id: novo.recipient_id,
                is_broadcast: false,
                sender_deleted: false,
                read_at: None,
                starred_at: None,
                archived_at: None,
                deleted_at: None,
                created_at: now,
                updated_at: now,
            },
            sender: Some(remetente(&novo.sender_id)),
            recipient: Some(destinatario("destino")),
        };

        self.linhas.lock().unwrap().push(view.clone());

        Box::pin(async move { Ok(view) })
    }

    fn create_broadcast(&self, novo: NewMessage, now: OffsetDateTime) -> Resposta<MessageView> {
        let view = MessageView {
            message: Message {
                id: MENSAGEM.to_owned(),
                subject: novo.subject,
                body: novo.body,
                sender_id: novo.sender_id.clone(),
                recipient_id: None,
                is_broadcast: true,
                sender_deleted: false,
                read_at: None,
                starred_at: None,
                archived_at: None,
                deleted_at: None,
                created_at: now,
                updated_at: now,
            },
            sender: Some(remetente(&novo.sender_id)),
            recipient: None,
        };

        self.linhas.lock().unwrap().push(view.clone());

        Box::pin(async move { Ok(view) })
    }

    fn set_read(&self, id: &str, now: OffsetDateTime) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        if let Some(view) = linhas.iter_mut().find(|view| view.message.id == id) {
            view.message.read_at = Some(now);
        }

        Box::pin(async { Ok(()) })
    }

    fn toggle_star(&self, id: &str, now: OffsetDateTime) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        if let Some(view) = linhas.iter_mut().find(|view| view.message.id == id) {
            view.message.starred_at = if view.message.starred_at.is_some() {
                None
            } else {
                Some(now)
            };
        }

        Box::pin(async { Ok(()) })
    }

    fn archive(&self, id: &str, now: OffsetDateTime) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        if let Some(view) = linhas.iter_mut().find(|view| view.message.id == id) {
            view.message.archived_at = Some(now);
        }

        Box::pin(async { Ok(()) })
    }

    fn soft_delete(&self, id: &str, by_sender: bool, now: OffsetDateTime) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        if let Some(view) = linhas.iter_mut().find(|view| view.message.id == id) {
            if by_sender {
                view.message.sender_deleted = true;
            } else {
                view.message.deleted_at = Some(now);
            }
        }

        Box::pin(async { Ok(()) })
    }
}

fn remetente(id: &str) -> MessageSender {
    MessageSender {
        id: id.to_owned(),
        name: "Quem Enviou".to_owned(),
        initials: "QE".to_owned(),
        avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
        role_name: "manager".to_owned(),
        dept: "Engenharia".to_owned(),
    }
}

fn destinatario(id: &str) -> MessageRecipient {
    MessageRecipient {
        id: id.to_owned(),
        name: "Quem Recebe".to_owned(),
        initials: "QR".to_owned(),
        avatar_gradient: "linear-gradient(135deg,#ff9500,#ff3b30)".to_owned(),
        role_name: "Analista".to_owned(),
        dept: "Engenharia".to_owned(),
    }
}

fn mensagem(de: &str, para: &str, lida: bool) -> MessageView {
    MessageView {
        message: Message {
            id: MENSAGEM.to_owned(),
            subject: "Reunião".to_owned(),
            body: "Podemos às 15h?".to_owned(),
            sender_id: de.to_owned(),
            recipient_id: Some(para.to_owned()),
            is_broadcast: false,
            sender_deleted: false,
            read_at: if lida {
                Some(time::macros::datetime!(2026-12-30 12:00 UTC))
            } else {
                None
            },
            starred_at: None,
            archived_at: None,
            deleted_at: None,
            created_at: time::macros::datetime!(2026-12-30 11:55 UTC),
            updated_at: time::macros::datetime!(2026-12-30 11:55 UTC),
        },
        sender: Some(remetente(de)),
        recipient: Some(destinatario(para)),
    }
}

fn montar(mensagens: Arc<Mensagens>) -> (Router, Arc<AccessTokens>) {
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

    let estado = MessagesState::new(
        MessageService::new(mensagens),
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
async fn the_inbox_answers_the_fields_of_the_screen() {
    let (app, tokens) = montar(Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]));

    let (status, body) = chamar(
        app,
        "GET",
        "/messages/inbox",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];

    assert_eq!(linha["subject"], serde_json::json!("Reunião"));
    assert_eq!(linha["preview"], serde_json::json!("Podemos às 15h?"));
    assert_eq!(linha["unread"], serde_json::json!(true));
    assert_eq!(linha["folder"], serde_json::json!("inbox"));
    assert_eq!(linha["sender"]["name"], serde_json::json!("Quem Enviou"));
    assert_eq!(linha["sender"]["roleName"], serde_json::json!("manager"));
    assert!(linha["time"].as_str().unwrap().starts_with("Há ") || linha["time"] == "Ontem");
    assert_eq!(body["data"].as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn the_sent_folder_answers_the_recipient_and_the_count_only_the_unread() {
    let (app, tokens) = montar(Mensagens::com(vec![
        mensagem(DONO, FUNCIONARIA, false),
        mensagem(DONO, ADMIN, true),
    ]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/messages/sent",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"][0]["folder"], serde_json::json!("sent"));
    assert_eq!(
        body["data"][0]["recipient"]["name"],
        serde_json::json!("Quem Recebe")
    );

    let (status, body) = chamar(
        app,
        "GET",
        "/messages/unread-count",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["count"], serde_json::json!(1));
}

#[tokio::test]
async fn a_message_is_404_for_a_stranger_and_200_for_the_recipient() {
    let (app, tokens) = montar(Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]));

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/messages/00000000-0000-4000-8000-0000000000aa",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Mensagem não encontrada")
    );

    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/messages/{MENSAGEM}"),
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(body["message"], serde_json::json!("Acesso negado"));

    let (status, body) = chamar(
        app,
        "GET",
        &format!("/messages/{MENSAGEM}"),
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["senderId"], serde_json::json!(DONO));
    assert_eq!(
        body["data"]["sender"]["dept"],
        serde_json::json!("Engenharia")
    );
    assert_eq!(
        body["data"]["recipient"]["id"],
        serde_json::json!(FUNCIONARIA)
    );
}

#[tokio::test]
async fn sending_answers_201_and_a_missing_recipient_is_404() {
    let (app, tokens) = montar(Mensagens::com(Vec::new()));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/messages",
        Some(
            serde_json::json!({ "recipientId": FUNCIONARIA, "subject": "Oi", "body": "Tudo bem?" }),
        ),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["subject"], serde_json::json!("Oi"));
    assert_eq!(body["data"]["isBroadcast"], serde_json::json!(false));

    let (status, body) = chamar(
        app,
        "POST",
        "/messages",
        Some(serde_json::json!({ "recipientId": FUNCIONARIA })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Corpo da mensagem é obrigatório")
    );

    let (app_sem_destino, tokens_sem_destino) = montar(Mensagens::sem_destinatario());

    let (status, body) = chamar(
        app_sem_destino,
        "POST",
        "/messages",
        Some(serde_json::json!({ "recipientId": "nao-existe", "body": "x" })),
        Some(&token(&tokens_sem_destino, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Destinatário não encontrado")
    );
}

#[tokio::test]
async fn the_broadcast_needs_manage_users_and_marks_the_message() {
    let (app, tokens) = montar(Mensagens::com(Vec::new()));

    let (status, _body) = chamar(
        app.clone(),
        "POST",
        "/messages/broadcast",
        Some(serde_json::json!({ "subject": "Aviso", "body": "Reunião às 15h" })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = chamar(
        app,
        "POST",
        "/messages/broadcast",
        Some(serde_json::json!({ "subject": "Aviso", "body": "Reunião às 15h" })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["isBroadcast"], serde_json::json!(true));
    assert_eq!(body["data"]["recipientId"], Value::Null);
}

#[tokio::test]
async fn the_state_routes_answer_the_message_and_the_delete_answers_the_text() {
    let (app, tokens) = montar(Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]));
    let autorizacao = token(&tokens, FUNCIONARIA);

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/messages/{MENSAGEM}/read"),
        Some(serde_json::json!({})),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert!(body["data"]["readAt"].is_string());
    assert!(
        body["data"].get("sender").is_none(),
        "a rota de estado devolve a mensagem sem os recortes de pessoa, como o Prisma"
    );

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/messages/{MENSAGEM}/star"),
        Some(serde_json::json!({})),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert!(body["data"]["starredAt"].is_string());

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/messages/{MENSAGEM}/archive"),
        Some(serde_json::json!({})),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert!(body["data"]["archivedAt"].is_string());

    let (status, body) = chamar(
        app,
        "DELETE",
        &format!("/messages/{MENSAGEM}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Mensagem removida")
    );
}

#[tokio::test]
async fn the_preview_is_the_first_120_letters_in_one_line() {
    let mut linha = mensagem(DONO, FUNCIONARIA, false);
    linha.message.body = format!("Primeira linha\n\nSegunda linha {}", "x".repeat(200));
    let (app, tokens) = montar(Mensagens::com(vec![linha]));

    let (status, body) = chamar(
        app,
        "GET",
        "/messages/inbox",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let previa = body["data"][0]["preview"].as_str().unwrap();

    assert_eq!(
        previa.chars().count(),
        121,
        "120 letras mais as reticências"
    );
    assert!(previa.starts_with("Primeira linha Segunda linha"));
    assert!(previa.ends_with('…'));
    assert!(!previa.contains('\n'), "a prévia é de uma linha só");
    assert_eq!(
        body["data"][0]["body"],
        serde_json::json!(format!(
            "Primeira linha\n\nSegunda linha {}",
            "x".repeat(200)
        )),
        "o corpo inteiro continua no payload"
    );
}

#[tokio::test]
async fn the_short_body_goes_whole_in_the_preview() {
    let (app, tokens) = montar(Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]));

    let (_status, body) = chamar(
        app,
        "GET",
        "/messages/inbox",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(
        body["data"][0]["preview"],
        serde_json::json!("Podemos às 15h?")
    );
}

#[tokio::test]
async fn the_page_and_the_limit_become_the_window_of_the_query() {
    let caixa = Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]);
    let (app, tokens) = montar(Arc::clone(&caixa));

    let (status, _body) = chamar(
        app,
        "GET",
        "/messages/inbox?page=3&limit=20",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        *caixa.janela.lock().unwrap(),
        Some((20, 40)),
        "página 3 com 20 pula 40"
    );
}

#[tokio::test]
async fn without_page_the_ceiling_is_the_same_hundred() {
    let caixa = Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]);
    let (app, tokens) = montar(Arc::clone(&caixa));

    let (_status, _body) = chamar(
        app,
        "GET",
        "/messages/inbox",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(*caixa.janela.lock().unwrap(), Some((100, 0)));
}

#[tokio::test]
async fn a_limit_above_the_ceiling_is_cut_not_refused() {
    let caixa = Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]);
    let (app, tokens) = montar(Arc::clone(&caixa));

    let (status, _body) = chamar(
        app,
        "GET",
        "/messages/inbox?limit=500",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(*caixa.janela.lock().unwrap(), Some((100, 0)));
}

#[tokio::test]
async fn a_page_that_is_not_a_number_is_400_with_the_nest_message() {
    let (app, tokens) = montar(Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]));

    let (status, body) = chamar(
        app,
        "GET",
        "/messages/inbox?page=abc",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("page precisa ser um número inteiro")
    );
}

#[tokio::test]
async fn a_page_below_one_is_400() {
    let (app, tokens) = montar(Mensagens::com(vec![mensagem(DONO, FUNCIONARIA, false)]));

    let (status, body) = chamar(
        app,
        "GET",
        "/messages/inbox?page=0",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("page precisa ser no mínimo 1")
    );
}
