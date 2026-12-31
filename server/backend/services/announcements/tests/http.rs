//! As rotas de comunicados, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_announcements::{AnnouncementService, AnnouncementsState, router};
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, Ajuste, Announcement, AnnouncementChange, AnnouncementRepository,
    AnnouncementStoreError, AnnouncementTemplate, AnnouncementTemplateRepository, AuditEntry,
    CurrentSession, Invite, LoginHistoryEntry, NewAnnouncement, NewAnnouncementTemplate, NewUser,
    RoleName, TemplateChange, User, UserProfile, UserRepository, UserStoreError,
};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, AnnouncementStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;
type RespostaModelo<T> = Pin<Box<dyn Future<Output = Result<T, AnnouncementStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const COMUNICADO: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/// Comunicados em memória.
#[derive(Default)]
struct Comunicados {
    linhas: Mutex<Vec<Announcement>>,
}

impl Comunicados {
    fn com(linhas: Vec<Announcement>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
        })
    }
}

impl AnnouncementRepository for Comunicados {
    fn list(&self) -> Resposta<Vec<Announcement>> {
        let mut linhas = self.linhas.lock().unwrap().clone();
        linhas.sort_by(|a, b| {
            b.pinned
                .cmp(&a.pinned)
                .then_with(|| b.created_at.cmp(&a.created_at))
        });

        Box::pin(async move { Ok(linhas) })
    }

    fn find(&self, id: &str) -> Resposta<Option<Announcement>> {
        let comunicado = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|comunicado| comunicado.id == id)
            .cloned();

        Box::pin(async move { Ok(comunicado) })
    }

    fn create(&self, novo: NewAnnouncement, now: OffsetDateTime) -> Resposta<Announcement> {
        let comunicado = Announcement {
            id: COMUNICADO.to_owned(),
            title: novo.title,
            body: novo.body,
            tag: novo.tag,
            tag_bg: novo.tag_bg,
            tag_color: novo.tag_color,
            pinned: novo.pinned,
            author_id: Some(novo.author_id),
            created_at: now,
            updated_at: now,
        };

        self.linhas.lock().unwrap().push(comunicado.clone());

        Box::pin(async move { Ok(comunicado) })
    }

    fn update(
        &self,
        id: &str,
        change: AnnouncementChange,
        now: OffsetDateTime,
    ) -> Resposta<Announcement> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(comunicado) = linhas.iter_mut().find(|comunicado| comunicado.id == id) else {
            return Box::pin(async { Err(AnnouncementStoreError::NotFound) });
        };

        if let Some(title) = change.title {
            comunicado.title = title;
        }
        if let Some(body) = change.body {
            comunicado.body = body;
        }
        if let Some(tag) = change.tag {
            comunicado.tag = tag;
        }
        if let Some(tag_bg) = change.tag_bg {
            comunicado.tag_bg = tag_bg;
        }
        if let Some(tag_color) = change.tag_color {
            comunicado.tag_color = tag_color;
        }
        if let Some(pinned) = change.pinned {
            comunicado.pinned = pinned;
        }
        comunicado.updated_at = now;

        let novo = comunicado.clone();

        Box::pin(async move { Ok(novo) })
    }

    fn delete(&self, id: &str) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        let antes = linhas.len();
        linhas.retain(|comunicado| comunicado.id != id);

        if linhas.len() == antes {
            return Box::pin(async { Err(AnnouncementStoreError::NotFound) });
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

fn comunicado_amostra(fixado: bool) -> Announcement {
    Announcement {
        id: COMUNICADO.to_owned(),
        title: "Novo horário".to_owned(),
        body: "A partir de janeiro o expediente começa às 9h.".to_owned(),
        tag: "Update".to_owned(),
        tag_bg: "var(--blue-tint)".to_owned(),
        tag_color: "var(--blue)".to_owned(),
        pinned: fixado,
        author_id: Some(DONO.to_owned()),
        created_at: time::macros::datetime!(2026-12-01 12:00 UTC),
        updated_at: time::macros::datetime!(2026-12-02 12:00 UTC),
    }
}

/// Modelos em memória.
#[derive(Default)]
struct Modelos {
    linhas: Mutex<Vec<AnnouncementTemplate>>,
}

impl Modelos {
    fn novo() -> Arc<Self> {
        Arc::new(Self::default())
    }
}

impl AnnouncementTemplateRepository for Modelos {
    fn list(&self) -> RespostaModelo<Vec<AnnouncementTemplate>> {
        let mut linhas = self.linhas.lock().unwrap().clone();
        linhas.sort_by_key(|modelo| std::cmp::Reverse(modelo.created_at));

        Box::pin(async move { Ok(linhas) })
    }

    fn find(&self, id: &str) -> RespostaModelo<Option<AnnouncementTemplate>> {
        let achado = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|modelo| modelo.id == id)
            .cloned();

        Box::pin(async move { Ok(achado) })
    }

    fn create(
        &self,
        novo: NewAnnouncementTemplate,
        now: OffsetDateTime,
    ) -> RespostaModelo<AnnouncementTemplate> {
        let mut linhas = self.linhas.lock().unwrap();

        let modelo = AnnouncementTemplate {
            id: format!("bbbbbbbb-bbbb-4bbb-8bbb-{:012}", linhas.len() + 1),
            title: novo.title,
            body: novo.body,
            tag: novo.tag,
            tag_bg: novo.tag_bg,
            tag_color: novo.tag_color,
            channel: novo.channel,
            audience: novo.audience,
            created_by_id: Some(novo.created_by_id),
            created_at: now,
            updated_at: now,
        };

        linhas.push(modelo.clone());

        Box::pin(async move { Ok(modelo) })
    }

    fn update(
        &self,
        id: &str,
        change: TemplateChange,
        now: OffsetDateTime,
    ) -> RespostaModelo<AnnouncementTemplate> {
        let id = id.to_owned();
        let mut linhas = self.linhas.lock().unwrap();

        let Some(modelo) = linhas.iter_mut().find(|modelo| modelo.id == id) else {
            return Box::pin(async move { Err(AnnouncementStoreError::NotFound) });
        };

        if let Some(title) = change.title {
            modelo.title = title;
        }
        if let Some(body) = change.body {
            modelo.body = body;
        }
        if let Some(tag) = change.tag {
            modelo.tag = tag;
        }
        if let Some(tag_bg) = change.tag_bg {
            modelo.tag_bg = tag_bg;
        }
        if let Some(tag_color) = change.tag_color {
            modelo.tag_color = tag_color;
        }
        match change.channel {
            Ajuste::Manter => {}
            Ajuste::Limpar => modelo.channel = None,
            Ajuste::Definir(valor) => modelo.channel = Some(valor),
        }
        match change.audience {
            Ajuste::Manter => {}
            Ajuste::Limpar => modelo.audience = None,
            Ajuste::Definir(valor) => modelo.audience = Some(valor),
        }

        modelo.updated_at = now;

        let modelo = modelo.clone();

        Box::pin(async move { Ok(modelo) })
    }

    fn delete(&self, id: &str) -> RespostaModelo<()> {
        let mut linhas = self.linhas.lock().unwrap();
        let antes = linhas.len();
        linhas.retain(|modelo| modelo.id != id);

        let apagou = linhas.len() != antes;

        Box::pin(async move {
            if apagou {
                Ok(())
            } else {
                Err(AnnouncementStoreError::NotFound)
            }
        })
    }
}

fn app(comunicados: Arc<Comunicados>) -> (Router, Arc<AccessTokens>) {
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

    let estado = AnnouncementsState::new(
        AnnouncementService::new(comunicados, Modelos::novo()),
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
async fn the_list_answers_the_announcement_fields_with_the_pinned_first() {
    let mut recente = comunicado_amostra(false);
    recente.id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb".to_owned();
    recente.title = "Mais recente".to_owned();
    recente.created_at = time::macros::datetime!(2026-12-10 12:00 UTC);

    let (app, tokens) = app(Comunicados::com(vec![recente, comunicado_amostra(true)]));

    let (status, body) = chamar(
        app,
        "GET",
        "/announcements",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];

    assert_eq!(linha["title"], serde_json::json!("Novo horário"));
    assert_eq!(linha["pinned"], serde_json::json!(true));
    assert_eq!(linha["tagBg"], serde_json::json!("var(--blue-tint)"));
    assert_eq!(linha["authorId"], serde_json::json!(DONO));
    assert_eq!(
        linha["createdAt"],
        serde_json::json!("2026-12-01T12:00:00.000Z")
    );
    assert_eq!(body["data"][1]["title"], serde_json::json!("Mais recente"));
}

#[tokio::test]
async fn without_a_session_the_list_is_401() {
    let (app, _tokens) = app(Comunicados::com(vec![comunicado_amostra(false)]));

    let (status, _body) = chamar(app, "GET", "/announcements", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn the_detail_is_an_empty_object_when_the_announcement_does_not_exist() {
    let (app, tokens) = app(Comunicados::com(vec![comunicado_amostra(false)]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        &format!("/announcements/{COMUNICADO}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["id"], serde_json::json!(COMUNICADO));

    let (status, body) = chamar(
        app,
        "GET",
        "/announcements/00000000-0000-4000-8000-0000000000aa",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!({}));
}

#[tokio::test]
async fn publishing_needs_create_announcement_and_answers_201_with_the_defaults() {
    let comunicados = Comunicados::com(Vec::new());
    let (app, tokens) = app(Arc::clone(&comunicados));

    let (status, _body) = chamar(
        app.clone(),
        "POST",
        "/announcements",
        Some(serde_json::json!({ "title": "Aviso", "body": "Texto" })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = chamar(
        app,
        "POST",
        "/announcements",
        Some(serde_json::json!({ "title": "Aviso", "body": "Texto" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["tag"], serde_json::json!("Update"));
    assert_eq!(body["data"]["tagColor"], serde_json::json!("var(--blue)"));
    assert_eq!(body["data"]["pinned"], serde_json::json!(false));
    assert_eq!(body["data"]["authorId"], serde_json::json!(DONO));

    assert_eq!(comunicados.linhas.lock().unwrap().len(), 1);
}

#[tokio::test]
async fn a_body_out_of_the_schema_is_400() {
    let (app, tokens) = app(Comunicados::com(Vec::new()));

    let (status, body) = chamar(
        app,
        "POST",
        "/announcements",
        Some(serde_json::json!({ "title": "Aviso" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Corpo deve ter pelo menos 1 caractere")
    );
}

#[tokio::test]
async fn editing_a_gone_announcement_is_404_and_a_bad_title_is_400() {
    let (app, tokens) = app(Comunicados::com(vec![comunicado_amostra(false)]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        "/announcements/00000000-0000-4000-8000-0000000000aa",
        Some(serde_json::json!({ "pinned": true })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Comunicado não encontrado")
    );

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/announcements/{COMUNICADO}"),
        Some(serde_json::json!({ "title": "" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Titulo deve ter de 1 a 300 caracteres")
    );

    let (status, body) = chamar(
        app,
        "PATCH",
        &format!("/announcements/{COMUNICADO}"),
        Some(serde_json::json!({ "pinned": true, "tag": "Feriado" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["pinned"], serde_json::json!(true));
    assert_eq!(body["data"]["tag"], serde_json::json!("Feriado"));
    assert_eq!(
        body["data"]["title"],
        serde_json::json!("Novo horário"),
        "campo que não veio não muda"
    );
}

#[tokio::test]
async fn removing_needs_delete_any_and_a_gone_announcement_is_404() {
    let (app, tokens) = app(Comunicados::com(vec![comunicado_amostra(false)]));

    let (status, _body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/announcements/{COMUNICADO}"),
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    let autorizacao = token(&tokens, ADMIN);

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/announcements/{COMUNICADO}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Comunicado removido")
    );

    let (status, body) = chamar(
        app,
        "DELETE",
        &format!("/announcements/{COMUNICADO}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Comunicado não encontrado")
    );
}

#[tokio::test]
async fn a_template_is_created_listed_edited_and_deleted() {
    let (app, tokens) = app(Comunicados::com(vec![]));
    let dono = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/announcements/templates",
        Some(serde_json::json!({
            "title": "Manutenção programada",
            "body": "O sistema fica fora do ar no sábado, das 22h às 2h.",
            "tag": "Manutenção",
            "channel": "e-mail",
            "audience": "toda a empresa",
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(
        body["data"]["title"],
        serde_json::json!("Manutenção programada")
    );
    assert_eq!(body["data"]["channel"], serde_json::json!("e-mail"));
    let modelo = body["data"]["id"].as_str().unwrap().to_owned();

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/announcements/templates",
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"].as_array().unwrap().len(), 1);
    // Modelo não é comunicado: a lista de comunicados continua vazia.
    let (status, body) = chamar(app.clone(), "GET", "/announcements", None, Some(&dono)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!([]));

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/announcements/templates/{modelo}"),
        Some(serde_json::json!({ "title": "Manutenção de sábado", "audience": "" })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["title"],
        serde_json::json!("Manutenção de sábado")
    );
    // Público vazio limpa a sugestão.
    assert!(body["data"]["audience"].is_null());

    let (status, _) = chamar(
        app.clone(),
        "DELETE",
        &format!("/announcements/templates/{modelo}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/announcements/templates",
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!([]));

    let (status, _) = chamar(
        app,
        "DELETE",
        &format!("/announcements/templates/{modelo}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_announcement_starts_from_a_template_and_survives_its_deletion() {
    let (app, tokens) = app(Comunicados::com(vec![]));
    let dono = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/announcements/templates",
        Some(serde_json::json!({
            "title": "Boas-vindas",
            "body": "Bem-vindo ao time. Na primeira semana, fale com o seu padrinho.",
            "tag": "Pessoas",
        })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let modelo = body["data"]["id"].as_str().unwrap().to_owned();

    // O corpo traz só o modelo: o resto vem preenchido, e o comunicado nasce normal.
    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/announcements",
        Some(serde_json::json!({ "templateId": modelo })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["title"], serde_json::json!("Boas-vindas"));
    assert_eq!(body["data"]["tag"], serde_json::json!("Pessoas"));
    assert_eq!(body["data"]["authorId"], serde_json::json!(DONO));
    // O vínculo morre no rascunho: não sai id de modelo na resposta do comunicado.
    assert!(body["data"].get("templateId").is_none());

    let comunicado = body["data"]["id"].as_str().unwrap().to_owned();

    // Apagar o modelo não toca no comunicado publicado.
    let (status, _) = chamar(
        app.clone(),
        "DELETE",
        &format!("/announcements/templates/{modelo}"),
        None,
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    let (status, body) = chamar(app.clone(), "GET", "/announcements", None, Some(&dono)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"][0]["id"], serde_json::json!(comunicado));
    assert_eq!(
        body["data"][0]["body"],
        serde_json::json!("Bem-vindo ao time. Na primeira semana, fale com o seu padrinho.")
    );

    // Modelo que não existe é 404, e não comunicado vazio.
    let (status, _) = chamar(
        app,
        "POST",
        "/announcements",
        Some(serde_json::json!({ "templateId": "00000000-0000-4000-8000-000000000000" })),
        Some(&dono),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_employee_neither_reads_nor_writes_templates() {
    let (app, tokens) = app(Comunicados::com(vec![]));
    let funcionaria = token(&tokens, FUNCIONARIA);

    let (status, _) = chamar(
        app.clone(),
        "GET",
        "/announcements/templates",
        None,
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, _) = chamar(
        app,
        "POST",
        "/announcements/templates",
        Some(serde_json::json!({ "title": "Meu modelo", "body": "Texto" })),
        Some(&funcionaria),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}
