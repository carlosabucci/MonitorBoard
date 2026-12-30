//! As rotas de projeto, exercitadas por HTTP de verdade contra um `Router`.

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
    Account, AccountStatus, AuditEntry, CurrentSession, LoginHistoryEntry, NewProject, NewUser,
    Project, ProjectChange, ProjectMember, ProjectRepository, ProjectStatus, ProjectStoreError,
    ProjectUser, RoleName, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_projects::{ProjectService, ProjectState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, ProjectStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";

/// Projetos em memória.
#[derive(Default)]
struct Projetos {
    linhas: Mutex<Vec<Project>>,
}

impl Projetos {
    fn com(linhas: Vec<Project>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
        })
    }
}

impl ProjectRepository for Projetos {
    fn list(&self) -> Resposta<Vec<Project>> {
        let linhas = self.linhas.lock().unwrap().clone();

        Box::pin(async move { Ok(linhas) })
    }

    fn find(&self, id: &str) -> Resposta<Option<Project>> {
        let projeto = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|projeto| projeto.id == id)
            .cloned();

        Box::pin(async move { Ok(projeto) })
    }

    fn create(&self, novo: NewProject, now: OffsetDateTime) -> Resposta<Project> {
        let mut linhas = self.linhas.lock().unwrap();

        let mut members = vec![ProjectMember {
            role: "owner".to_owned(),
            user: ProjectUser {
                id: novo.creator_id.clone(),
                name: "Quem Cria".to_owned(),
                initials: "QC".to_owned(),
                avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
            },
        }];

        // O banco deduplica por (projeto, usuário) com ON CONFLICT: o fake faz igual.
        let mut vistos: Vec<String> = vec![novo.creator_id.clone()];

        for membro in &novo.member_ids {
            if vistos.contains(membro) {
                continue;
            }
            vistos.push(membro.clone());

            members.push(ProjectMember {
                role: "member".to_owned(),
                user: ProjectUser {
                    id: membro.clone(),
                    name: "Membro".to_owned(),
                    initials: "ME".to_owned(),
                    avatar_gradient: "linear-gradient(135deg,#28cd41,#0071e3)".to_owned(),
                },
            });
        }

        let projeto = Project {
            id: "p1".to_owned(),
            name: novo.name,
            description: novo.description,
            progress: 0,
            color: novo.color,
            status: ProjectStatus::Active,
            status_label: "Em andamento".to_owned(),
            deadline: novo.deadline,
            start_date: Some(now),
            created_at: Some(now),
            updated_at: Some(now),
            members,
            task_count: 0,
            tasks_done: 0,
            tasks_review: 0,
        };

        linhas.push(projeto.clone());

        Box::pin(async move { Ok(projeto) })
    }

    fn update(&self, id: &str, change: ProjectChange) -> Resposta<Project> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(projeto) = linhas.iter_mut().find(|projeto| projeto.id == id) else {
            return Box::pin(async { Err(ProjectStoreError::NotFound) });
        };

        if let Some(nome) = change.name {
            projeto.name = nome;
        }
        if let Some(progresso) = change.progress {
            projeto.progress = progresso;
        }
        if let Some(estado) = change.status {
            projeto.status = estado;
        }
        if let Some(rotulo) = change.status_label {
            projeto.status_label = rotulo;
        }

        let novo = projeto.clone();

        Box::pin(async move { Ok(novo) })
    }

    fn soft_delete(&self, id: &str, _now: OffsetDateTime) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        linhas.retain(|projeto| projeto.id != id);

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

fn projeto(id: &str, nome: &str, tarefas: i64) -> Project {
    Project {
        id: id.to_owned(),
        name: nome.to_owned(),
        description: Some("Descrição".to_owned()),
        progress: 40,
        color: "var(--blue)".to_owned(),
        status: ProjectStatus::Active,
        status_label: "Em andamento".to_owned(),
        deadline: Some(time::macros::datetime!(2027-01-12 12:00 UTC)),
        start_date: Some(time::macros::datetime!(2026-12-01 12:00 UTC)),
        created_at: Some(time::macros::datetime!(2026-12-01 12:00 UTC)),
        updated_at: Some(time::macros::datetime!(2026-12-02 12:00 UTC)),
        members: vec![ProjectMember {
            role: "owner".to_owned(),
            user: ProjectUser {
                id: DONO.to_owned(),
                name: "Dono".to_owned(),
                initials: "DO".to_owned(),
                avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
            },
        }],
        task_count: tarefas,
        tasks_done: 0,
        tasks_review: 0,
    }
}

fn app(projetos: Arc<Projetos>) -> (Router, Arc<AccessTokens>) {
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

    let estado = ProjectState::new(
        ProjectService::new(projetos),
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
async fn the_list_answers_the_card_fields_the_screen_reads() {
    let (app, tokens) = app(Projetos::com(vec![projeto("p1", "Projeto Um", 3)]));

    let (status, body) = chamar(
        app,
        "GET",
        "/projects",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let cartao = &body["data"][0];

    assert_eq!(cartao["name"], serde_json::json!("Projeto Um"));
    assert_eq!(cartao["taskCount"], serde_json::json!(3));
    assert_eq!(cartao["_count"]["tasks"], serde_json::json!(3));
    assert_eq!(cartao["team"], serde_json::json!(["DO"]));
    assert_eq!(cartao["teamFull"][0]["initials"], serde_json::json!("DO"));
    assert_eq!(
        cartao["deadline"],
        serde_json::json!("2027-01-12T12:00:00.000Z"),
        "o cartao manda o instante em ISO: quem formata e a tela"
    );
    assert_eq!(cartao["statusBg"], serde_json::json!("var(--blue-tint)"));
    assert_eq!(cartao["statusColor"], serde_json::json!("var(--blue)"));
    assert_eq!(cartao["members"][0]["role"], serde_json::json!("owner"));
    assert_eq!(cartao["tasks"]["total"], serde_json::json!(3));
    assert_eq!(cartao["tasks"]["done"], serde_json::json!(0));
    assert_eq!(cartao["tasks"]["review"], serde_json::json!(0));
    // Progresso 40 e prazo em 2027: já andou e não venceu.
    assert_eq!(cartao["situation"], serde_json::json!("in_progress"));
}

#[tokio::test]
async fn the_card_is_in_review_when_the_project_has_a_task_in_review() {
    let mut com_revisao = projeto("p1", "Projeto Um", 3);
    com_revisao.tasks_review = 2;
    let (app, tokens) = app(Projetos::com(vec![com_revisao]));

    let (status, body) = chamar(
        app,
        "GET",
        "/projects",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let cartao = &body["data"][0];

    assert_eq!(cartao["tasks"]["review"], serde_json::json!(2));
    assert_eq!(cartao["situation"], serde_json::json!("in_review"));
}

#[tokio::test]
async fn the_detail_answers_the_project_select_and_404_for_the_rest() {
    let (app, tokens) = app(Projetos::com(vec![projeto("p1", "Projeto Um", 3)]));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(app.clone(), "GET", "/projects/p1", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["deadline"],
        serde_json::json!("2027-01-12T12:00:00.000Z")
    );
    assert!(
        body["data"].get("team").is_none(),
        "o detalhe nao tem o campo do cartao"
    );
    assert!(body["data"].get("taskCount").is_none());

    let (status, body) = chamar(app, "GET", "/projects/nao-existe", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Projeto não encontrado"));
}

#[tokio::test]
async fn creating_needs_manage_projects_and_answers_201() {
    let pessoas = Projetos::com(Vec::new());
    let (app, tokens) = app(Arc::clone(&pessoas));

    let (status, _) = chamar(
        app.clone(),
        "POST",
        "/projects",
        Some(serde_json::json!({ "name": "Novo" })),
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = chamar(
        app,
        "POST",
        "/projects",
        Some(serde_json::json!({
            "name": "Novo",
            "memberIds": [FUNCIONARIA, FUNCIONARIA],
        })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["name"], serde_json::json!("Novo"));
    assert_eq!(body["data"]["color"], serde_json::json!("var(--blue)"));

    let linhas = pessoas.linhas.lock().unwrap();
    assert_eq!(
        linhas[0].members.len(),
        2,
        "criador como owner e o membro uma vez"
    );
    assert_eq!(linhas[0].members[0].role, "owner");
    assert_eq!(linhas[0].members[1].role, "member");
}

#[tokio::test]
async fn update_changes_the_progress_and_the_status() {
    let (app, tokens) = app(Projetos::com(vec![projeto("p1", "Projeto Um", 0)]));

    let (status, body) = chamar(
        app,
        "PATCH",
        "/projects/p1",
        Some(serde_json::json!({ "progress": 80, "status": "completed", "statusLabel": "Concluído" })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["progress"], serde_json::json!(80));
    assert_eq!(body["data"]["status"], serde_json::json!("completed"));
    assert_eq!(body["data"]["statusLabel"], serde_json::json!("Concluído"));
}

#[tokio::test]
async fn an_out_of_range_progress_is_400() {
    let (app, tokens) = app(Projetos::com(vec![projeto("p1", "Projeto Um", 0)]));

    let (status, body) = chamar(
        app,
        "PATCH",
        "/projects/p1",
        Some(serde_json::json!({ "progress": 101 })),
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Progresso deve ficar entre 0 e 100")
    );
}

#[tokio::test]
async fn removing_answers_the_message_and_the_project_leaves_the_list() {
    let projetos = Projetos::com(vec![projeto("p1", "Projeto Um", 0)]);
    let (app, tokens) = app(Arc::clone(&projetos));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        "/projects/p1",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Projeto removido")
    );

    let (_, body) = chamar(app, "GET", "/projects", None, Some(&autorizacao)).await;

    assert_eq!(body["data"], serde_json::json!([]));
}

#[tokio::test]
async fn a_request_without_a_session_is_401() {
    let (app, _tokens) = app(Projetos::com(Vec::new()));

    let (status, _) = chamar(app, "GET", "/projects", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
