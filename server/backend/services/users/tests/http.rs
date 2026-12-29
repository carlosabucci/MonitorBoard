//! As rotas de pessoas, exercitadas por HTTP de verdade contra um `Router`.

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
    Account, AccountStatus, AuditEntry, CurrentSession, LoginHistoryEntry, NewUser, PeopleAudit,
    PeoplePage, PeopleQuery, PeopleRepository, PeopleStoreError, Person, PersonChange, RoleName,
    User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_users::{PeopleService, PeopleState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, PeopleStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";

/// Pessoas em memória.
#[derive(Default)]
struct Pessoas {
    linhas: Mutex<Vec<Person>>,
    auditoria: Mutex<Vec<PeopleAudit>>,
    avisos: Mutex<Vec<(String, String)>>,
    preferencias: Mutex<std::collections::HashMap<String, Value>>,
}

impl Pessoas {
    fn com(linhas: Vec<Person>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
            ..Self::default()
        })
    }
}

impl PeopleRepository for Pessoas {
    fn list(&self, query: PeopleQuery) -> Resposta<PeoplePage> {
        let linhas = self.linhas.lock().unwrap().clone();
        let busca = query.search.clone().unwrap_or_default().to_lowercase();

        let filtradas: Vec<Person> = linhas
            .into_iter()
            .filter(|pessoa| {
                busca.is_empty()
                    || pessoa.name.to_lowercase().contains(&busca)
                    || pessoa.email.to_lowercase().contains(&busca)
            })
            .collect();

        let total = i64::try_from(filtradas.len()).unwrap_or(i64::MAX);
        let inicio = usize::try_from((query.page - 1) * query.limit).unwrap_or(0);
        let fim = inicio + usize::try_from(query.limit).unwrap_or(0);
        let pagina = filtradas
            .into_iter()
            .skip(inicio)
            .take(fim.saturating_sub(inicio))
            .collect();

        Box::pin(async move {
            Ok(PeoplePage {
                people: pagina,
                total,
            })
        })
    }

    fn pending(&self) -> Resposta<Vec<Person>> {
        let linhas = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|pessoa| pessoa.role == RoleName::Pending)
            .cloned()
            .collect();

        Box::pin(async move { Ok(linhas) })
    }

    fn find(&self, id: &str) -> Resposta<Option<Person>> {
        let pessoa = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|pessoa| pessoa.id == id)
            .cloned();

        Box::pin(async move { Ok(pessoa) })
    }

    fn update(&self, id: &str, change: PersonChange) -> Resposta<Person> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(pessoa) = linhas.iter_mut().find(|pessoa| pessoa.id == id) else {
            return Box::pin(async { Err(PeopleStoreError::NotFound) });
        };

        if let Some(nome) = change.name {
            pessoa.name = nome;
        }
        if let Some(iniciais) = change.initials {
            pessoa.initials = iniciais;
        }
        if let Some(dept) = change.dept {
            pessoa.dept = dept;
        }
        if let Some(gradiente) = change.avatar_gradient {
            pessoa.avatar_gradient = gradiente;
        }
        if let Some(foto) = change.avatar_url {
            pessoa.avatar_url = foto;
        }

        let nova = pessoa.clone();

        Box::pin(async move { Ok(nova) })
    }

    fn assign_role(&self, id: &str, role: RoleName) -> Resposta<Person> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(pessoa) = linhas.iter_mut().find(|pessoa| pessoa.id == id) else {
            return Box::pin(async { Err(PeopleStoreError::NotFound) });
        };

        pessoa.role = role;
        let nova = pessoa.clone();

        Box::pin(async move { Ok(nova) })
    }

    fn suspend(&self, id: &str) -> Resposta<Person> {
        self.trocar_status(id, "suspended")
    }

    fn restore(&self, id: &str) -> Resposta<Person> {
        self.trocar_status(id, "active")
    }

    fn soft_delete(&self, id: &str, _now: OffsetDateTime) -> Resposta<()> {
        let mut linhas = self.linhas.lock().unwrap();
        linhas.retain(|pessoa| pessoa.id != id);

        Box::pin(async { Ok(()) })
    }

    fn other_active_owners(&self, id: &str) -> Resposta<i64> {
        let quantos = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|pessoa| pessoa.role == RoleName::Owner && pessoa.id != id)
            .count();

        Box::pin(async move { Ok(i64::try_from(quantos).unwrap_or(i64::MAX)) })
    }

    fn preferences(&self, id: &str) -> Resposta<Option<Value>> {
        let existe = self.linhas.lock().unwrap().iter().any(|p| p.id == id);
        let valor = self
            .preferencias
            .lock()
            .unwrap()
            .get(id)
            .cloned()
            .unwrap_or_else(|| serde_json::json!({}));

        Box::pin(async move { if existe { Ok(Some(valor)) } else { Ok(None) } })
    }

    fn set_preferences(&self, id: &str, preferences: Value) -> Resposta<Value> {
        self.preferencias
            .lock()
            .unwrap()
            .insert(id.to_owned(), preferences.clone());

        Box::pin(async move { Ok(preferences) })
    }

    fn merge_preferences(&self, id: &str, patch: Value, max_bytes: i64) -> Resposta<Option<Value>> {
        let existe = self.linhas.lock().unwrap().iter().any(|p| p.id == id);
        if !existe {
            return Box::pin(async { Ok(None) });
        }

        let mut guardadas = self.preferencias.lock().unwrap();
        let mut mescladas = guardadas
            .get(id)
            .and_then(|valor| valor.as_object().cloned())
            .unwrap_or_default();

        if let Some(novo) = patch.as_object() {
            for (chave, valor) in novo {
                mescladas.insert(chave.clone(), valor.clone());
            }
        }

        let mescladas = Value::Object(mescladas);
        let teto = usize::try_from(max_bytes).unwrap_or(usize::MAX);

        if mescladas.to_string().len() > teto {
            return Box::pin(async { Ok(None) });
        }

        guardadas.insert(id.to_owned(), mescladas.clone());

        Box::pin(async move { Ok(Some(mescladas)) })
    }

    fn audit(&self, entry: PeopleAudit) -> Resposta<()> {
        self.auditoria.lock().unwrap().push(entry);

        Box::pin(async { Ok(()) })
    }

    fn notify(&self, user_id: &str, title: &str, body: &str) -> Resposta<()> {
        self.avisos
            .lock()
            .unwrap()
            .push((user_id.to_owned(), format!("{title}|{body}")));

        Box::pin(async { Ok(()) })
    }
}

impl Pessoas {
    fn trocar_status(&self, id: &str, status: &str) -> Resposta<Person> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(pessoa) = linhas.iter_mut().find(|pessoa| pessoa.id == id) else {
            return Box::pin(async { Err(PeopleStoreError::NotFound) });
        };

        status.clone_into(&mut pessoa.account_status);
        let nova = pessoa.clone();

        Box::pin(async move { Ok(nova) })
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

fn pessoa(id: &str, nome: &str, role: RoleName) -> Person {
    Person {
        id: id.to_owned(),
        name: nome.to_owned(),
        email: format!("{}@teste.local", nome.to_lowercase().replace(' ', ".")),
        initials: "XX".to_owned(),
        dept: "Engenharia".to_owned(),
        role,
        status: "offline".to_owned(),
        avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
        avatar_url: None,
        account_status: "active".to_owned(),
        created_at: None,
        last_login_at: None,
        two_factor_enabled: false,
    }
}

fn app(pessoas: Arc<Pessoas>) -> (Router, Arc<AccessTokens>) {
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

    let service = PeopleService::new(pessoas);
    let estado = PeopleState::new(service, Authenticator::new(Arc::clone(&tokens), contas));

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
async fn list_answers_the_page_and_the_meta() {
    let pessoas = Pessoas::com(vec![
        pessoa("u1", "Ana Paula", RoleName::Employee),
        pessoa("u2", "Carlos Abucci", RoleName::Admin),
        pessoa("u3", "Bruno Lima", RoleName::Employee),
    ]);
    let (app, tokens) = app(pessoas);

    let (status, body) = chamar(
        app,
        "GET",
        "/users?page=1&limit=2",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["data"].as_array().unwrap().len(), 2);
    assert_eq!(body["data"]["meta"]["total"], serde_json::json!(3));
    assert_eq!(body["data"]["meta"]["totalPages"], serde_json::json!(2));
}

#[tokio::test]
async fn list_filters_by_the_search_term() {
    let pessoas = Pessoas::com(vec![
        pessoa("u1", "Ana Paula", RoleName::Employee),
        pessoa("u2", "Carlos Abucci", RoleName::Admin),
    ]);
    let (app, tokens) = app(pessoas);

    let (status, body) = chamar(
        app,
        "GET",
        "/users?search=carlos",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["meta"]["total"], serde_json::json!(1));
    assert_eq!(
        body["data"]["data"][0]["name"],
        serde_json::json!("Carlos Abucci")
    );
}

#[tokio::test]
async fn the_pending_queue_needs_manage_roles() {
    let pessoas = Pessoas::com(vec![pessoa("u9", "Novo Membro", RoleName::Pending)]);
    let (app, tokens) = app(pessoas);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/users/pending",
        None,
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"].as_array().unwrap().len(), 1);

    let (status, _) = chamar(
        app,
        "GET",
        "/users/pending",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn find_answers_404_with_the_nest_message() {
    let (app, tokens) = app(Pessoas::com(vec![]));

    let (status, body) = chamar(
        app,
        "GET",
        "/users/nao-existe",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["message"], serde_json::json!("Usuário não encontrado"));
}

#[tokio::test]
async fn update_recomputes_the_initials_and_audits() {
    let pessoas = Pessoas::com(vec![pessoa("u1", "Ana Paula", RoleName::Employee)]);
    let (app, tokens) = app(Arc::clone(&pessoas));

    let (status, body) = chamar(
        app,
        "PATCH",
        "/users/u1",
        Some(serde_json::json!({ "name": "Ana Souza" })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["name"], serde_json::json!("Ana Souza"));
    assert_eq!(body["data"]["initials"], serde_json::json!("AS"));
    assert_eq!(body["data"]["roleName"], serde_json::json!("employee"));

    let auditoria = pessoas.auditoria.lock().unwrap();
    assert_eq!(auditoria.len(), 1);
    assert_eq!(auditoria[0].action, "user_update");
    assert_eq!(auditoria[0].actor_id, ADMIN);
    assert_eq!(auditoria[0].target_id, "u1");
}

#[tokio::test]
async fn assign_role_refuses_the_actor_itself_and_notifies_the_target() {
    let pessoas = Pessoas::com(vec![
        pessoa(ADMIN, "Admin", RoleName::Admin),
        pessoa("u1", "Ana Paula", RoleName::Employee),
    ]);
    let (app, tokens) = app(Arc::clone(&pessoas));
    let autorizacao = token(&tokens, ADMIN);

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/users/{ADMIN}/role"),
        Some(serde_json::json!({ "roleName": "manager" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Não pode alterar o próprio cargo")
    );

    let (status, body) = chamar(
        app,
        "PATCH",
        "/users/u1/role",
        Some(serde_json::json!({ "roleName": "manager" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["roleName"], serde_json::json!("manager"));

    let avisos = pessoas.avisos.lock().unwrap();
    assert_eq!(avisos.len(), 1);
    assert_eq!(avisos[0].0, "u1");
    assert!(avisos[0].1.contains("Cargo atribuído"));
    assert!(avisos[0].1.contains("manager"));
}

#[tokio::test]
async fn an_unknown_role_is_400() {
    let (app, tokens) = app(Pessoas::com(vec![pessoa("u1", "Ana", RoleName::Employee)]));

    let (status, body) = chamar(
        app,
        "PATCH",
        "/users/u1/role",
        Some(serde_json::json!({ "roleName": "imperador" })),
        Some(&token(&tokens, ADMIN)),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["message"], serde_json::json!("Cargo inválido"));
}

#[tokio::test]
async fn suspend_and_remove_refuse_the_actor_itself() {
    let pessoas = Pessoas::com(vec![
        pessoa(ADMIN, "Admin", RoleName::Admin),
        pessoa("u1", "Ana Paula", RoleName::Employee),
    ]);
    let (app, tokens) = app(pessoas);
    let autorizacao = token(&tokens, ADMIN);

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/users/{ADMIN}/suspend"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Não pode suspender a própria conta")
    );

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/users/{ADMIN}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Não pode remover a própria conta")
    );

    let (status, body) = chamar(app, "DELETE", "/users/u1", None, Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Usuário removido")
    );
}

#[tokio::test]
async fn the_last_owner_cannot_delete_itself_but_another_one_can() {
    let pessoas = Pessoas::com(vec![pessoa(DONO, "Dono", RoleName::Owner)]);
    let (primeiro, tokens) = app(pessoas);

    let (status, body) = chamar(
        primeiro,
        "DELETE",
        "/users/me",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(
        body["message"],
        serde_json::json!("O último owner da conta não pode se excluir")
    );

    let pessoas2 = Pessoas::com(vec![
        pessoa(DONO, "Dono", RoleName::Owner),
        pessoa("u2", "Outro Dono", RoleName::Owner),
    ]);
    let (app2, tokens2) = app(pessoas2);

    let (status, body) = chamar(
        app2,
        "DELETE",
        "/users/me",
        None,
        Some(&token(&tokens2, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["message"], serde_json::json!("Conta removida"));
}

#[tokio::test]
async fn preferences_are_read_and_merged_like_the_nest_does() {
    let pessoas = Pessoas::com(vec![pessoa(FUNCIONARIA, "Ana", RoleName::Employee)]);
    let (app, tokens) = app(pessoas);
    let autorizacao = token(&tokens, FUNCIONARIA);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/users/me/preferences",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["preferences"], serde_json::json!({}));

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        "/users/me/preferences",
        Some(serde_json::json!({ "theme": "dark", "density": "compact" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["preferences"]["theme"],
        serde_json::json!("dark")
    );

    // `PATCH` faz merge raso: o que não veio no corpo continua gravado.
    let (_, body) = chamar(
        app,
        "PATCH",
        "/users/me/preferences",
        Some(serde_json::json!({ "theme": "light" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(
        body["data"]["preferences"],
        serde_json::json!({ "theme": "light", "density": "compact" })
    );
}

#[tokio::test]
async fn a_request_without_a_session_is_401() {
    let (app, _tokens) = app(Pessoas::com(vec![]));

    let (status, _) = chamar(app, "GET", "/users", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
