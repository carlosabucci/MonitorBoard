//! As rotas de RH, exercitadas por HTTP de verdade contra um `Router`.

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
    Account, AccountStatus, AuditEntry, CategoriaDeKudo, CurrentSession, HiringRole,
    HiringRoleChange, HrAudit, HrNote, HrNoteView, HrPerson, HrRepository, HrStoreError, Invite,
    KudoDoMes, Kudos, KudosView, LoginHistoryEntry, NewHiringRole, NewHrNote, NewUser, PulseSurvey,
    RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_hr::{HrService, HrState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, HrStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const NOTA: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VAGA: &str = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/// O RH em memória.
struct Rh {
    notas: Mutex<Vec<HrNote>>,
    vagas: Mutex<Vec<HiringRole>>,
    kudos: Mutex<Vec<Kudos>>,
    auditorias: Mutex<Vec<HrAudit>>,
    pesquisa: Mutex<Option<PulseSurvey>>,
}

impl Rh {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            notas: Mutex::new(vec![nota_amostra()]),
            vagas: Mutex::new(Vec::new()),
            kudos: Mutex::new(Vec::new()),
            auditorias: Mutex::new(Vec::new()),
            pesquisa: Mutex::new(Some(pesquisa_amostra(12))),
        })
    }
}

impl HrRepository for Rh {
    fn notes(&self, subject_id: Option<&str>) -> Resposta<Vec<HrNoteView>> {
        let notas: Vec<HrNoteView> = self
            .notas
            .lock()
            .unwrap()
            .iter()
            .filter(|nota| subject_id.is_none_or(|id| nota.subject_id == id))
            .map(|nota| HrNoteView {
                note: nota.clone(),
                subject: Some(HrPerson {
                    id: nota.subject_id.clone(),
                    name: "Pessoa".to_owned(),
                    initials: "PE".to_owned(),
                }),
                author: Some(HrPerson {
                    id: nota.author_id.clone(),
                    name: "Autora".to_owned(),
                    initials: String::new(),
                }),
            })
            .collect();

        Box::pin(async move { Ok(notas) })
    }

    fn find_note(&self, id: &str) -> Resposta<Option<HrNote>> {
        let nota = self
            .notas
            .lock()
            .unwrap()
            .iter()
            .find(|nota| nota.id == id)
            .cloned();

        Box::pin(async move { Ok(nota) })
    }

    fn user_exists(&self, id: &str) -> Resposta<bool> {
        let existe = id == DONO || id == FUNCIONARIA;

        Box::pin(async move { Ok(existe) })
    }

    fn create_note(&self, nova: NewHrNote, now: OffsetDateTime) -> Resposta<HrNote> {
        let criada = HrNote {
            id: NOTA.to_owned(),
            subject_id: nova.subject_id,
            author_id: nova.author_id,
            title: nova.title,
            body: nova.body,
            private: nova.private,
            created_at: now,
            updated_at: now,
        };

        self.notas.lock().unwrap().push(criada.clone());

        Box::pin(async move { Ok(criada) })
    }

    fn delete_note(&self, id: &str, entry: HrAudit) -> Resposta<()> {
        self.notas.lock().unwrap().retain(|nota| nota.id != id);
        self.auditorias.lock().unwrap().push(entry);

        Box::pin(async { Ok(()) })
    }

    fn hiring(&self) -> Resposta<Vec<HiringRole>> {
        let vagas = self.vagas.lock().unwrap().clone();

        Box::pin(async move { Ok(vagas) })
    }

    fn create_hiring(&self, nova: NewHiringRole, now: OffsetDateTime) -> Resposta<HiringRole> {
        let vaga = HiringRole {
            id: VAGA.to_owned(),
            title: nova.title,
            dept: nova.dept,
            stage: nova.stage,
            candidates: nova.candidates,
            deadline: nova.deadline,
            urgency: nova.urgency,
            urgency_color: nova.urgency_color,
            open: nova.open,
            link_vaga: nova.link_vaga,
            pais: nova.pais,
            regiao: nova.regiao,
            tipo_contrato: nova.tipo_contrato,
            modelo_trabalho: nova.modelo_trabalho,
            cidade: nova.cidade,
            senioridade: nova.senioridade,
            requisitos: nova.requisitos,
            remuneracao_min: nova.remuneracao_min,
            remuneracao_max: nova.remuneracao_max,
            moeda: nova.moeda,
            periodo_remuneracao: nova.periodo_remuneracao,
            created_at: now,
            updated_at: now,
        };

        self.vagas.lock().unwrap().push(vaga.clone());

        Box::pin(async move { Ok(vaga) })
    }

    fn update_hiring(
        &self,
        id: &str,
        change: HiringRoleChange,
        now: OffsetDateTime,
    ) -> Resposta<HiringRole> {
        let mut vagas = self.vagas.lock().unwrap();

        let Some(vaga) = vagas.iter_mut().find(|vaga| vaga.id == id) else {
            return Box::pin(async { Err(HrStoreError::NotFound) });
        };

        if let Some(title) = change.title {
            vaga.title = title;
        }
        if let Some(stage) = change.stage {
            vaga.stage = stage;
        }
        if let Some(candidates) = change.candidates {
            vaga.candidates = candidates;
        }
        if let Some(pais) = change.pais {
            vaga.pais = Some(pais);
        }
        if let Some(tipo_contrato) = change.tipo_contrato {
            vaga.tipo_contrato = Some(tipo_contrato);
        }
        if let Some(requisitos) = change.requisitos {
            vaga.requisitos = requisitos;
        }
        if let Some(remuneracao_min) = change.remuneracao_min {
            vaga.remuneracao_min = Some(remuneracao_min);
        }
        if let Some(remuneracao_max) = change.remuneracao_max {
            vaga.remuneracao_max = Some(remuneracao_max);
        }
        if let Some(moeda) = change.moeda {
            vaga.moeda = Some(moeda);
        }
        if let Some(periodo_remuneracao) = change.periodo_remuneracao {
            vaga.periodo_remuneracao = Some(periodo_remuneracao);
        }
        vaga.updated_at = now;

        let nova = vaga.clone();

        Box::pin(async move { Ok(nova) })
    }

    fn latest_survey(&self) -> Resposta<Option<PulseSurvey>> {
        let pesquisa = self.pesquisa.lock().unwrap().clone();

        Box::pin(async move { Ok(pesquisa) })
    }

    fn latest_kudos(&self, limite: i64) -> Resposta<Vec<KudosView>> {
        let kudos: Vec<KudosView> = self
            .kudos
            .lock()
            .unwrap()
            .iter()
            .take(usize::try_from(limite).unwrap_or(0))
            .map(|kudos| KudosView {
                kudos: kudos.clone(),
                giver: Some(HrPerson {
                    id: kudos.giver_id.clone(),
                    name: "Quem deu".to_owned(),
                    initials: "QD".to_owned(),
                }),
                receiver: Some(HrPerson {
                    id: kudos.to_id.clone(),
                    name: "Quem recebeu".to_owned(),
                    initials: "QR".to_owned(),
                }),
            })
            .collect();

        Box::pin(async move { Ok(kudos) })
    }

    fn kudos_since(&self, _desde: OffsetDateTime) -> Resposta<Vec<KudoDoMes>> {
        let kudos: Vec<KudoDoMes> = self
            .kudos
            .lock()
            .unwrap()
            .iter()
            .map(|kudos| KudoDoMes {
                to_id: kudos.to_id.clone(),
                categoria: kudos.categoria,
            })
            .collect();

        Box::pin(async move { Ok(kudos) })
    }

    fn active_user_count(&self) -> Resposta<i64> {
        Box::pin(async { Ok(5) })
    }

    fn people_by_ids(&self, ids: &[String]) -> Resposta<Vec<HrPerson>> {
        let pessoas: Vec<HrPerson> = ids
            .iter()
            .map(|id| HrPerson {
                id: id.clone(),
                name: "Pessoa".to_owned(),
                initials: "PE".to_owned(),
            })
            .collect();

        Box::pin(async move { Ok(pessoas) })
    }

    fn create_kudos(
        &self,
        giver_id: &str,
        to_id: &str,
        message: &str,
        categoria: Option<CategoriaDeKudo>,
        now: OffsetDateTime,
    ) -> Resposta<Kudos> {
        let kudos = Kudos {
            id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd".to_owned(),
            giver_id: giver_id.to_owned(),
            to_id: to_id.to_owned(),
            message: message.to_owned(),
            categoria,
            created_at: now,
        };

        self.kudos.lock().unwrap().push(kudos.clone());

        Box::pin(async move { Ok(kudos) })
    }
}

fn nota_amostra() -> HrNote {
    HrNote {
        id: NOTA.to_owned(),
        subject_id: FUNCIONARIA.to_owned(),
        author_id: DONO.to_owned(),
        title: "Feedback".to_owned(),
        body: "Bom trabalho".to_owned(),
        private: true,
        created_at: time::macros::datetime!(2026-12-20 12:00 UTC),
        updated_at: time::macros::datetime!(2026-12-20 12:00 UTC),
    }
}

/// A pesquisa de pulse com um número de respondentes, para exercitar a regra de
/// anonimato (#158 §7).
fn pesquisa_amostra(respondentes: i32) -> PulseSurvey {
    PulseSurvey {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc".to_owned(),
        week: 51,
        year: 2026,
        satisfaction: 74,
        workload: 60,
        recognition: 70,
        alignment: 80,
        response_count: respondentes,
        total_expected: 20,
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

fn app(rh: Arc<Rh>) -> (Router, Arc<AccessTokens>) {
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

    let estado = HrState::new(
        HrService::new(rh),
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
async fn the_notes_list_carries_the_two_people() {
    let (app, tokens) = app(Rh::novo());

    let (status, body) = chamar(app, "GET", "/hr/notes", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let linha = &body["data"][0];

    assert_eq!(linha["title"], serde_json::json!("Feedback"));
    assert_eq!(linha["private"], serde_json::json!(true));
    assert_eq!(linha["subject"]["name"], serde_json::json!("Pessoa"));
    assert_eq!(linha["author"]["name"], serde_json::json!("Autora"));
    assert!(
        linha["author"].get("initials").is_none(),
        "o autor vem sem iniciais, como no select do Nest"
    );
    assert_eq!(
        linha["createdAt"],
        serde_json::json!("2026-12-20T12:00:00.000Z")
    );
}

#[tokio::test]
async fn a_note_needs_an_existing_person_and_a_body() {
    let (app, tokens) = app(Rh::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/notes",
        Some(serde_json::json!({
            "subjectId": "99999999-9999-4999-8999-999999999999",
            "title": "Feedback",
            "body": "Bom trabalho",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Usuário não encontrado"));

    let (status, body) = chamar(
        app,
        "POST",
        "/hr/notes",
        Some(serde_json::json!({
            "subjectId": FUNCIONARIA,
            "title": "Feedback",
            "body": "Bom trabalho",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["private"], serde_json::json!(true));
    assert_eq!(body["data"]["authorId"], serde_json::json!(DONO));
}

#[tokio::test]
async fn only_the_author_removes_a_note() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/hr/notes/{NOTA}"),
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Apenas o autor pode remover")
    );
    // Quem não apagou não deixa rastro de remoção.
    assert!(rh.auditorias.lock().unwrap().is_empty());

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/hr/notes/{NOTA}"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["message"], serde_json::json!("Nota removida"));

    // A remoção de nota de RH deixa rastro em `AuditLog` (#158 §7).
    let auditorias = rh.auditorias.lock().unwrap().clone();
    assert_eq!(auditorias.len(), 1);
    assert_eq!(auditorias[0].action, "hr_note_delete");
    assert_eq!(auditorias[0].actor_id, DONO);
    assert_eq!(auditorias[0].note_id, NOTA);
    assert_eq!(
        auditorias[0].old_value,
        Some(serde_json::json!({ "subjectId": FUNCIONARIA, "title": "Feedback" }))
    );

    let (status, body) = chamar(
        app,
        "DELETE",
        &format!("/hr/notes/{NOTA}"),
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Nota não encontrada"));
}

#[tokio::test]
async fn a_hiring_role_defaults_the_stage_and_the_urgency() {
    let (app, tokens) = app(Rh::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/hiring",
        Some(serde_json::json!({
            "title": "Dev",
            "dept": "Engenharia",
            "pais": "BR",
            "tipoContrato": "clt",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["stage"], serde_json::json!("screening"));
    assert_eq!(body["data"]["urgency"], serde_json::json!("Normal"));
    assert_eq!(
        body["data"]["urgencyColor"],
        serde_json::json!("var(--blue)")
    );
    assert_eq!(body["data"]["open"], serde_json::json!(true));

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/hr/hiring/{VAGA}"),
        Some(serde_json::json!({ "stage": "offer", "candidates": 3 })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["stage"], serde_json::json!("offer"));
    assert_eq!(body["data"]["candidates"], serde_json::json!(3));

    let (status, _) = chamar(
        app,
        "PATCH",
        "/hr/hiring/00000000-0000-4000-8000-0000000000aa",
        Some(serde_json::json!({ "stage": "offer" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn the_pulse_answers_the_survey_the_kudos_and_the_aggregates() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({ "toId": FUNCIONARIA, "message": "Mandou bem" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    assert_eq!(dados["survey"]["satisfaction"], serde_json::json!(74));
    assert_eq!(
        dados["kudos"][0]["message"],
        serde_json::json!("Mandou bem")
    );
    assert_eq!(dados["agregados"]["totalMes"], serde_json::json!(1));
    assert_eq!(
        dados["agregados"]["pessoasReconhecidas"],
        serde_json::json!(1)
    );
    assert_eq!(dados["agregados"]["pessoasTotal"], serde_json::json!(5));
    assert_eq!(dados["agregados"]["saude"], serde_json::json!(74));
    assert_eq!(
        dados["agregados"]["topReconhecidos"][0]["id"],
        serde_json::json!(FUNCIONARIA)
    );
    // Sem categoria escolhida, a lista sai vazia: nada de "outros" inventado.
    assert_eq!(dados["agregados"]["categoriasMes"], serde_json::json!([]));
    assert_eq!(dados["kudos"][0]["categoria"], serde_json::Value::Null);
}

#[tokio::test]
async fn a_kudo_can_carry_a_categoria() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({
            "toId": FUNCIONARIA,
            "message": "Destravou o deploy",
            "categoria": "colaboracao",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["categoria"], serde_json::json!("colaboracao"));

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["agregados"]["categoriasMes"],
        serde_json::json!([{ "categoria": "colaboracao", "kudos": 1 }])
    );
}

#[tokio::test]
async fn a_kudo_without_a_categoria_stays_out_of_the_card() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({
            "toId": FUNCIONARIA,
            "message": "Valeu",
            "categoria": null,
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["kudos"][0]["categoria"],
        serde_json::Value::Null
    );
    assert_eq!(
        body["data"]["agregados"]["categoriasMes"],
        serde_json::json!([])
    );
}

#[tokio::test]
async fn a_categoria_outside_the_list_is_refused() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));

    let (status, _) = chamar(
        app,
        "POST",
        "/hr/kudos",
        Some(serde_json::json!({
            "toId": FUNCIONARIA,
            "message": "Mandou bem",
            "categoria": "genialidade",
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_categoria_card_counts_and_sorts() {
    let rh = Rh::novo();
    let (app, tokens) = app(Arc::clone(&rh));
    let autorizacao = token(&tokens, DONO);

    for categoria in [
        Some("resultado"),
        Some("inovacao"),
        Some("resultado"),
        Some("apoio"),
        Some("resultado"),
        Some("inovacao"),
        None,
    ] {
        let (status, _) = chamar(
            app.clone(),
            "POST",
            "/hr/kudos",
            Some(serde_json::json!({
                "toId": FUNCIONARIA,
                "message": "Mandou bem",
                "categoria": categoria,
            })),
            Some(&autorizacao),
        )
        .await;

        assert_eq!(status, StatusCode::CREATED);
    }

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    // Maior contagem primeiro; empate pelo nome da categoria.
    assert_eq!(
        body["data"]["agregados"]["categoriasMes"],
        serde_json::json!([
            { "categoria": "resultado", "kudos": 3 },
            { "categoria": "inovacao", "kudos": 2 },
            { "categoria": "apoio", "kudos": 1 },
        ])
    );
    assert_eq!(body["data"]["agregados"]["totalMes"], serde_json::json!(7));
}

#[tokio::test]
async fn the_pulse_hides_the_numbers_below_three_respondents() {
    let rh = Rh::novo();
    *rh.pesquisa.lock().unwrap() = Some(pesquisa_amostra(2));

    let (app, tokens) = app(Arc::clone(&rh));

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    // A pesquisa continua identificada (semana, ano, respondentes), mas as notas
    // não saem: com duas respostas o número aponta quem respondeu.
    assert_eq!(dados["survey"]["responseCount"], serde_json::json!(2));
    assert_eq!(dados["survey"]["week"], serde_json::json!(51));
    assert_eq!(dados["survey"]["satisfaction"], serde_json::Value::Null);
    assert_eq!(dados["survey"]["workload"], serde_json::Value::Null);
    assert_eq!(dados["survey"]["recognition"], serde_json::Value::Null);
    assert_eq!(dados["survey"]["alignment"], serde_json::Value::Null);
    assert_eq!(dados["agregados"]["saude"], serde_json::Value::Null);
}

#[tokio::test]
async fn the_pulse_shows_the_numbers_with_three_respondents() {
    let rh = Rh::novo();
    *rh.pesquisa.lock().unwrap() = Some(pesquisa_amostra(3));

    let (app, tokens) = app(Arc::clone(&rh));

    let (status, body) = chamar(app, "GET", "/hr/pulse", None, Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    assert_eq!(dados["survey"]["satisfaction"], serde_json::json!(74));
    assert_eq!(dados["agregados"]["saude"], serde_json::json!(74));
}

#[tokio::test]
async fn everything_needs_the_hr_permission() {
    let (app, tokens) = app(Rh::novo());

    let (status, resposta) = chamar(
        app,
        "GET",
        "/hr/notes",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    let body = resposta;
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão: view:hr_notes")
    );
}
