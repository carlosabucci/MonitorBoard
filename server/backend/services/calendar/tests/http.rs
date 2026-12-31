//! As rotas de calendário, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_calendar::{CalendarService, CalendarState, router};
use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, CalendarActivity, CalendarEvent, CalendarEventChange,
    CalendarEventType, CalendarFeed, CalendarNotification, CalendarParticipant, CalendarPerson,
    CalendarRepository, CalendarStoreError, CurrentSession, Invite, LoginHistoryEntry,
    NewCalendarEvent, NewUser, RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, CalendarStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const EVENTO: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/// Eventos em memória, com as notificações que o serviço mandou.
#[derive(Default)]
struct Eventos {
    linhas: Mutex<Vec<CalendarEvent>>,
    notificacoes: Mutex<Vec<CalendarNotification>>,
    limpezas: Mutex<Vec<String>>,
    atividades: Mutex<Vec<CalendarActivity>>,
    feeds: Mutex<Vec<CalendarFeed>>,
}

impl Eventos {
    fn com(linhas: Vec<CalendarEvent>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
            ..Self::default()
        })
    }
}

impl CalendarRepository for Eventos {
    fn list_for_user(&self, user_id: &str) -> Resposta<Vec<CalendarEvent>> {
        let linhas: Vec<CalendarEvent> = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|evento| {
                evento
                    .creator
                    .as_ref()
                    .is_some_and(|criador| criador.id == user_id)
                    || evento
                        .attendees
                        .iter()
                        .any(|participante| participante.id == user_id)
            })
            .cloned()
            .collect();

        Box::pin(async move { Ok(linhas) })
    }

    fn find(&self, id: &str) -> Resposta<Option<CalendarEvent>> {
        let evento = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|evento| evento.id == id)
            .cloned();

        Box::pin(async move { Ok(evento) })
    }

    fn active_user_ids(&self) -> Resposta<Vec<String>> {
        Box::pin(async { Ok(vec![DONO.to_owned(), FUNCIONARIA.to_owned()]) })
    }

    fn create_feed(
        &self,
        user_id: &str,
        token: &str,
        now: OffsetDateTime,
    ) -> Resposta<CalendarFeed> {
        let mut feeds = self.feeds.lock().unwrap();

        for feed in feeds.iter_mut() {
            if feed.user_id == user_id && feed.revoked_at.is_none() {
                feed.revoked_at = Some(now);
            }
        }

        let feed = CalendarFeed {
            id: format!("feed-{}", feeds.len() + 1),
            user_id: user_id.to_owned(),
            token: token.to_owned(),
            created_at: now,
            revoked_at: None,
        };

        feeds.push(feed.clone());

        Box::pin(async move { Ok(feed) })
    }

    fn find_feed(&self, token: &str) -> Resposta<Option<CalendarFeed>> {
        let achado = self
            .feeds
            .lock()
            .unwrap()
            .iter()
            .find(|feed| feed.token == token && feed.revoked_at.is_none())
            .cloned();

        Box::pin(async move { Ok(achado) })
    }

    fn revoke_feed(&self, user_id: &str, now: OffsetDateTime) -> Resposta<bool> {
        let mut feeds = self.feeds.lock().unwrap();
        let mut revogou = false;

        for feed in feeds.iter_mut() {
            if feed.user_id == user_id && feed.revoked_at.is_none() {
                feed.revoked_at = Some(now);
                revogou = true;
            }
        }

        Box::pin(async move { Ok(revogou) })
    }

    fn create(&self, novo: NewCalendarEvent, now: OffsetDateTime) -> Resposta<CalendarEvent> {
        let mut linhas = self.linhas.lock().unwrap();

        let participantes: Vec<CalendarParticipant> = novo
            .attendee_ids
            .iter()
            .map(|id| CalendarParticipant {
                id: id.clone(),
                name: "Participante".to_owned(),
                initials: "PA".to_owned(),
                avatar_gradient: "linear-gradient(135deg,#28cd41,#0071e3)".to_owned(),
            })
            .collect();

        let evento = CalendarEvent {
            id: EVENTO.to_owned(),
            title: novo.title,
            description: novo.description,
            date: novo.date,
            time: novo.time,
            end_time: novo.end_time,
            color: novo.color,
            event_type: novo.event_type,
            created_at: Some(now),
            updated_at: Some(now),
            creator: Some(CalendarPerson {
                id: novo.creator_id,
                name: "Quem Cria".to_owned(),
                initials: "QC".to_owned(),
            }),
            attendees: participantes,
        };

        linhas.push(evento.clone());

        Box::pin(async move { Ok(evento) })
    }

    fn update(
        &self,
        id: &str,
        change: CalendarEventChange,
        now: OffsetDateTime,
    ) -> Resposta<CalendarEvent> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(evento) = linhas.iter_mut().find(|evento| evento.id == id) else {
            return Box::pin(async { Err(CalendarStoreError::NotFound) });
        };

        if let Some(titulo) = change.title {
            evento.title = titulo;
        }
        if let Some(descricao) = change.description {
            evento.description = Some(descricao);
        }
        if let Some(dia) = change.date {
            evento.date = dia;
        }
        if let Some(hora) = change.time {
            evento.time = Some(hora);
        }
        if let Some(fim) = change.end_time {
            evento.end_time = Some(fim);
        }
        if let Some(cor) = change.color {
            evento.color = cor;
        }
        if let Some(tipo) = change.event_type {
            evento.event_type = tipo;
        }
        evento.updated_at = Some(now);

        let novo = evento.clone();

        Box::pin(async move { Ok(novo) })
    }

    fn soft_delete(&self, id: &str, _now: OffsetDateTime) -> Resposta<()> {
        self.linhas.lock().unwrap().retain(|evento| evento.id != id);

        Box::pin(async { Ok(()) })
    }

    fn notify(&self, notification: CalendarNotification, _now: OffsetDateTime) -> Resposta<()> {
        self.notificacoes.lock().unwrap().push(notification);

        Box::pin(async { Ok(()) })
    }

    fn clear_notifications(&self, event_id: &str) -> Resposta<()> {
        self.limpezas.lock().unwrap().push(event_id.to_owned());

        Box::pin(async { Ok(()) })
    }

    fn cancel_event(
        &self,
        event_id: &str,
        notification: CalendarNotification,
        _now: OffsetDateTime,
    ) -> Resposta<()> {
        // O mesmo efeito do store de verdade, numa chamada só: limpa, notifica e remove.
        self.limpezas.lock().unwrap().push(event_id.to_owned());
        self.notificacoes.lock().unwrap().push(notification);
        self.linhas
            .lock()
            .unwrap()
            .retain(|evento| evento.id != event_id);

        Box::pin(async { Ok(()) })
    }

    fn record_activity(&self, activity: CalendarActivity, _now: OffsetDateTime) -> Resposta<()> {
        self.atividades.lock().unwrap().push(activity);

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

fn evento(criador: &str, participantes: &[&str]) -> CalendarEvent {
    CalendarEvent {
        id: EVENTO.to_owned(),
        title: "Reunião semanal".to_owned(),
        description: Some("Pauta".to_owned()),
        date: "2026-12-29".to_owned(),
        time: Some("10:00".to_owned()),
        end_time: Some("11:00".to_owned()),
        color: "var(--blue)".to_owned(),
        event_type: CalendarEventType::Meeting,
        created_at: Some(time::macros::datetime!(2026-12-20 12:00 UTC)),
        updated_at: Some(time::macros::datetime!(2026-12-20 12:00 UTC)),
        creator: Some(CalendarPerson {
            id: criador.to_owned(),
            name: "Dono".to_owned(),
            initials: "DO".to_owned(),
        }),
        attendees: participantes
            .iter()
            .map(|id| CalendarParticipant {
                id: (*id).to_owned(),
                name: "Participante".to_owned(),
                initials: "PA".to_owned(),
                avatar_gradient: "linear-gradient(135deg,#28cd41,#0071e3)".to_owned(),
            })
            .collect(),
    }
}

fn app(eventos: Arc<Eventos>) -> (Router, Arc<AccessTokens>) {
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

    let estado = CalendarState::new(
        CalendarService::new(eventos),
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
async fn the_list_answers_the_event_select_for_creator_and_attendee() {
    let (app, tokens) = app(Eventos::com(vec![evento(DONO, &[FUNCIONARIA])]));

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/calendar/events",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];

    assert_eq!(linha["title"], serde_json::json!("Reunião semanal"));
    assert_eq!(linha["date"], serde_json::json!("2026-12-29"));
    assert_eq!(linha["time"], serde_json::json!("10:00"));
    assert_eq!(linha["endTime"], serde_json::json!("11:00"));
    assert_eq!(linha["type"], serde_json::json!("meeting"));
    assert_eq!(linha["creator"]["initials"], serde_json::json!("DO"));
    assert!(
        linha["creator"].get("avatarGradient").is_none(),
        "o criador vem sem o gradiente, como no select do Nest"
    );
    assert_eq!(
        linha["attendees"][0]["avatarGradient"],
        serde_json::json!("linear-gradient(135deg,#28cd41,#0071e3)")
    );

    // Quem não é criador nem participante não vê o evento.
    let (status, body) = chamar(
        app,
        "GET",
        "/calendar/events",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"], serde_json::json!([]));
}

#[tokio::test]
async fn creating_answers_201_with_the_creator_as_attendee_and_notifies_the_rest() {
    let eventos = Eventos::com(Vec::new());
    let (app, tokens) = app(Arc::clone(&eventos));

    let (status, body) = chamar(
        app,
        "POST",
        "/calendar/events",
        Some(serde_json::json!({
            "title": "Planejamento",
            "date": "2026-12-30",
            "time": "09:00",
            "attendeeIds": [FUNCIONARIA],
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["color"], serde_json::json!("var(--blue)"));
    assert_eq!(body["data"]["type"], serde_json::json!("event"));

    let linhas = eventos.linhas.lock().unwrap();
    assert_eq!(linhas[0].attendees.len(), 2, "criador mais o convidado");
    assert_eq!(linhas[0].attendees[0].id, DONO);
    drop(linhas);

    let notificacoes = eventos.notificacoes.lock().unwrap();
    assert_eq!(notificacoes[0].user_ids, vec![FUNCIONARIA.to_owned()]);
    assert_eq!(notificacoes[0].title, "📅 Novo evento: Planejamento");
    assert_eq!(
        notificacoes[0].body,
        "Quem Chama criou o evento \"Planejamento\" para 2026-12-30 às 09:00."
    );
    drop(notificacoes);

    assert_eq!(eventos.atividades.lock().unwrap().len(), 1);
}

#[tokio::test]
async fn an_event_without_attendees_goes_to_every_active_user() {
    let eventos = Eventos::com(Vec::new());
    let (app, tokens) = app(Arc::clone(&eventos));

    let (status, _) = chamar(
        app,
        "POST",
        "/calendar/events",
        Some(serde_json::json!({ "title": "Aviso", "date": "2026-12-31" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    let linhas = eventos.linhas.lock().unwrap();
    assert_eq!(linhas[0].attendees.len(), 2, "todos os ativos");
}

#[tokio::test]
async fn a_participant_cannot_edit_or_remove_but_the_creator_can() {
    let eventos = Eventos::com(vec![evento(DONO, &[FUNCIONARIA])]);
    let (app, tokens) = app(Arc::clone(&eventos));

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/calendar/events/{EVENTO}"),
        Some(serde_json::json!({ "title": "Outro" })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão para editar este evento")
    );

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/calendar/events/{EVENTO}"),
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão para remover este evento")
    );

    let (status, body) = chamar(
        app,
        "PATCH",
        &format!("/calendar/events/{EVENTO}"),
        Some(serde_json::json!({ "title": "Outro", "time": "14:00" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["title"], serde_json::json!("Outro"));
    assert_eq!(body["data"]["time"], serde_json::json!("14:00"));

    let notificacoes = eventos.notificacoes.lock().unwrap();
    assert_eq!(notificacoes[0].user_ids, vec![FUNCIONARIA.to_owned()]);
    assert_eq!(notificacoes[0].title, "✏️ Evento atualizado: Outro");
}

#[tokio::test]
async fn an_admin_can_edit_an_event_he_did_not_create() {
    let (app, tokens) = app(Eventos::com(vec![evento(DONO, &[FUNCIONARIA])]));

    let (status, _) = chamar(
        app,
        "PATCH",
        &format!("/calendar/events/{EVENTO}"),
        Some(serde_json::json!({ "title": "Do admin" })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn removing_answers_the_message_and_clears_the_notifications() {
    let eventos = Eventos::com(vec![evento(DONO, &[FUNCIONARIA])]);
    let (app, tokens) = app(Arc::clone(&eventos));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/calendar/events/{EVENTO}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Evento removido e notificações limpas")
    );
    assert_eq!(
        eventos.limpezas.lock().unwrap().as_slice(),
        &[EVENTO.to_owned()]
    );

    let (_, body) = chamar(app, "GET", "/calendar/events", None, Some(&autorizacao)).await;

    assert_eq!(body["data"], serde_json::json!([]));
}

#[tokio::test]
async fn a_gone_event_is_404_and_a_non_uuid_is_400() {
    let (app, tokens) = app(Eventos::com(Vec::new()));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        "/calendar/events/00000000-0000-4000-8000-0000000000aa",
        Some(serde_json::json!({ "title": "x" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Evento não encontrado"));

    let (status, body) = chamar(
        app,
        "DELETE",
        "/calendar/events/nao-e-uuid",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Validation failed (uuid is expected)")
    );
}

#[tokio::test]
async fn a_bad_body_is_400_with_the_rule_that_failed() {
    let (app, tokens) = app(Eventos::com(Vec::new()));

    let (status, body) = chamar(
        app,
        "POST",
        "/calendar/events",
        Some(serde_json::json!({ "title": "x", "date": "29/12/2026" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Data invalida (AAAA-MM-DD)")
    );
}

#[tokio::test]
async fn a_request_without_a_session_is_401() {
    let (app, _tokens) = app(Eventos::com(Vec::new()));

    let (status, _) = chamar(app, "GET", "/calendar/events", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

/// Chama a rota e devolve o corpo como texto, com o tipo declarado.
///
/// O feed não é JSON: `chamar` devolveria `Null` e não daria para conferir o `.ics`.
async fn chamar_texto(app: Router, caminho: &str) -> (StatusCode, String, Option<String>) {
    let request = Request::builder().method("GET").uri(caminho);

    let response = app
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let tipo = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|valor| valor.to_str().ok())
        .map(str::to_owned);
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    (status, String::from_utf8_lossy(&bytes).into_owned(), tipo)
}

/// O caminho da URL devolvida na criação, como o cliente assinaria.
///
/// A URL traz o prefixo `/api/v1` que o `main` põe ao montar a API; aqui o `Router` é
/// testado solto, então o prefixo sai. O resto do caminho é o mesmo que o cliente usa.
fn caminho_da_url(url: &str) -> String {
    let sem_esquema = url.split_once("://").map_or(url, |(_esquema, resto)| resto);
    let caminho = sem_esquema
        .split_once('/')
        .map_or("/", |(_host, resto)| resto);

    format!("/{caminho}").replace("/api/v1", "")
}

#[tokio::test]
async fn the_feed_is_signed_without_a_session_and_carries_the_events() {
    let (app, tokens) = app(Eventos::com(vec![evento(DONO, &[FUNCIONARIA])]));

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/calendar/feed",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let url = body["data"]["url"].as_str().unwrap().to_owned();

    assert!(
        url.rsplit('.').next() == Some("ics"),
        "a URL devolvida termina em .ics: {url}"
    );
    assert!(url.contains("/calendar/feed/"));

    // Sem cabeçalho de sessão: quem assina é o Google Calendar, não o app.
    let (status, corpo, tipo) = chamar_texto(app.clone(), &caminho_da_url(&url)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(tipo.as_deref(), Some("text/calendar; charset=utf-8"));
    assert!(corpo.starts_with("BEGIN:VCALENDAR\r\n"));
    assert!(corpo.ends_with("END:VCALENDAR\r\n"));
    assert!(corpo.contains(&format!("UID:{EVENTO}@monitorboard")));
    assert!(corpo.contains("SUMMARY:Reunião semanal"));
    // Com hora o evento vai no fuso declarado, não em UTC cru.
    assert!(corpo.contains("DTSTART;TZID=America/Sao_Paulo:20261229T100000"));
    assert!(corpo.contains("DTEND;TZID=America/Sao_Paulo:20261229T110000"));

    // O token vale para quem é dono dele, e o feed mostra o que a pessoa vê na tela.
    let (status, corpo, _tipo) = chamar_texto(app, &caminho_da_url(&url)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(corpo.contains("DTSTAMP:"));
}

#[tokio::test]
async fn revoking_the_feed_kills_the_address_at_once() {
    let (app, tokens) = app(Eventos::com(vec![evento(DONO, &[])]));

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/calendar/feed",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let caminho = caminho_da_url(body["data"]["url"].as_str().unwrap());

    let (status, _) = chamar(
        app.clone(),
        "DELETE",
        "/calendar/feed",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);

    let (status, _corpo, _tipo) = chamar_texto(app.clone(), &caminho).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // Revogar sem feed vivo é 404, não sucesso silencioso.
    let (status, _) = chamar(
        app,
        "DELETE",
        "/calendar/feed",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn asking_again_rotates_the_token_and_the_old_address_stops_working() {
    let (app, tokens) = app(Eventos::com(vec![evento(DONO, &[])]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/calendar/feed",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let primeiro = caminho_da_url(body["data"]["url"].as_str().unwrap());

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/calendar/feed",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    let segundo = caminho_da_url(body["data"]["url"].as_str().unwrap());

    assert_ne!(primeiro, segundo);

    let (status, _corpo, _tipo) = chamar_texto(app.clone(), &primeiro).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, _corpo, _tipo) = chamar_texto(app, &segundo).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_token_that_never_existed_and_a_path_without_ics_are_both_404() {
    let (app, _tokens) = app(Eventos::com(vec![evento(DONO, &[])]));

    let (status, _corpo, _tipo) = chamar_texto(app.clone(), "/calendar/feed/nao-existe.ics").await;

    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, _corpo, _tipo) = chamar_texto(app, "/calendar/feed/sem-extensao").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}
