//! As rotas de relatório, exercitadas por HTTP de verdade contra um `Router`.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use monitorboard_auth::{AccessTokens, Authenticator, TokenSettings};
use monitorboard_domain::{
    Account, AccountStatus, AuditEntry, CurrentSession, Invite, LoginHistoryEntry, NewUser,
    ReportMessage, ReportRepository, ReportStoreError, ReportSurvey, ReportTask, ReportTransaction,
    ReportUser, RoleName, TransactionType, User, UserProfile, UserRepository, UserStoreError,
};
use monitorboard_reports::{ReportService, ReportState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, ReportStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";

/// O banco dos relatórios em memória.
struct Relatorios {
    txs: Vec<ReportTransaction>,
    tarefas: Vec<ReportTask>,
    mensagens: Vec<ReportMessage>,
    pesquisa: Option<ReportSurvey>,
    feedback: i64,
}

impl Relatorios {
    fn novo() -> Arc<Self> {
        Arc::new(Self {
            txs: vec![
                ReportTransaction {
                    amount: 1000.5,
                    transaction_type: TransactionType::Revenue,
                    category: "Vendas".to_owned(),
                    date: time::macros::datetime!(2026-11-10 12:00 UTC),
                },
                ReportTransaction {
                    amount: 2500.0,
                    transaction_type: TransactionType::Revenue,
                    category: "Vendas".to_owned(),
                    date: time::macros::datetime!(2026-12-10 12:00 UTC),
                },
                ReportTransaction {
                    amount: 500.25,
                    transaction_type: TransactionType::Expense,
                    category: "Infra".to_owned(),
                    date: time::macros::datetime!(2026-12-11 12:00 UTC),
                },
                ReportTransaction {
                    amount: 250.0,
                    transaction_type: TransactionType::Expense,
                    category: "Marketing".to_owned(),
                    date: time::macros::datetime!(2026-11-12 12:00 UTC),
                },
            ],
            tarefas: vec![
                ReportTask {
                    assignee_id: Some(DONO.to_owned()),
                    status: "done".to_owned(),
                    due_date: None,
                    completed_at: Some(OffsetDateTime::now_utc()),
                    created_at: OffsetDateTime::now_utc(),
                },
                ReportTask {
                    assignee_id: Some(DONO.to_owned()),
                    status: "todo".to_owned(),
                    due_date: Some(time::macros::datetime!(2026-01-01 12:00 UTC)),
                    completed_at: None,
                    created_at: OffsetDateTime::now_utc(),
                },
                ReportTask {
                    assignee_id: Some(FUNCIONARIA.to_owned()),
                    status: "done".to_owned(),
                    due_date: None,
                    completed_at: None,
                    created_at: OffsetDateTime::now_utc(),
                },
            ],
            mensagens: vec![ReportMessage {
                sender_id: DONO.to_owned(),
                created_at: OffsetDateTime::now_utc(),
            }],
            pesquisa: Some(ReportSurvey {
                satisfaction: 74,
                response_count: 12,
                total_expected: 20,
                week: 51,
                year: 2026,
            }),
            feedback: 3,
        })
    }
}

impl ReportRepository for Relatorios {
    fn transactions(&self) -> Resposta<Vec<ReportTransaction>> {
        let mut txs = self.txs.clone();
        txs.sort_by_key(|linha| std::cmp::Reverse(linha.date));

        Box::pin(async move { Ok(txs) })
    }

    fn active_users(&self) -> Resposta<Vec<ReportUser>> {
        Box::pin(async {
            Ok(vec![
                ReportUser {
                    id: DONO.to_owned(),
                    name: "Dono".to_owned(),
                    initials: "DO".to_owned(),
                    dept: "Diretoria".to_owned(),
                    role: "owner".to_owned(),
                    avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
                },
                ReportUser {
                    id: FUNCIONARIA.to_owned(),
                    name: "Funcionária".to_owned(),
                    initials: "FU".to_owned(),
                    dept: "Produto".to_owned(),
                    role: "employee".to_owned(),
                    avatar_gradient: "linear-gradient(135deg,#28cd41,#0071e3)".to_owned(),
                },
            ])
        })
    }

    fn tasks(&self) -> Resposta<Vec<ReportTask>> {
        let tarefas = self.tarefas.clone();

        Box::pin(async move { Ok(tarefas) })
    }

    fn messages(&self) -> Resposta<Vec<ReportMessage>> {
        let mensagens = self.mensagens.clone();

        Box::pin(async move { Ok(mensagens) })
    }

    fn activity_tasks(&self, _desde: OffsetDateTime) -> Resposta<Vec<ReportTask>> {
        let tarefas = self.tarefas.clone();

        Box::pin(async move { Ok(tarefas) })
    }

    fn activity_messages(&self, _desde: OffsetDateTime) -> Resposta<Vec<ReportMessage>> {
        let mensagens = self.mensagens.clone();

        Box::pin(async move { Ok(mensagens) })
    }

    fn latest_survey(&self) -> Resposta<Option<ReportSurvey>> {
        let pesquisa = self.pesquisa;

        Box::pin(async move { Ok(pesquisa) })
    }

    fn open_feedback(&self) -> Resposta<i64> {
        let total = self.feedback;

        Box::pin(async move { Ok(total) })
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

fn app(relatorios: Arc<Relatorios>) -> (Router, Arc<AccessTokens>) {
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

    let estado = ReportState::new(
        ReportService::new(relatorios),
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
    token: Option<&str>,
) -> (StatusCode, Value) {
    let mut request = Request::builder().method(metodo).uri(caminho);

    if let Some(token) = token {
        request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
    }

    let response = app
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(Value::Null),
    )
}

#[tokio::test]
async fn the_overview_answers_the_kpis_with_nulls_where_there_is_no_source() {
    let (app, tokens) = app(Relatorios::novo());

    let (status, body) = chamar(
        app,
        "GET",
        "/reports/overview?period=fev",
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let kpis = &body["data"]["kpis"];

    assert_eq!(kpis["mrr"], serde_json::json!(3501));
    assert_eq!(kpis["arr"], serde_json::json!(42006));
    assert_eq!(kpis["expenses"], serde_json::json!(750));
    assert_eq!(kpis["profitMargin"], serde_json::json!(79));
    assert_eq!(kpis["activeUsers"], serde_json::json!(2));
    assert_eq!(kpis["tasksDone"], serde_json::json!(2));
    assert_eq!(kpis["tasksTotal"], serde_json::json!(3));
    assert_eq!(kpis["messagesSent"], serde_json::json!(1));
    assert_eq!(kpis["npsScore"], serde_json::json!(74));
    assert_eq!(kpis["churnRate"], serde_json::Value::Null);
    assert_eq!(kpis["uptime"], serde_json::Value::Null);
    assert_eq!(kpis["openTickets"], serde_json::json!(3));
    assert_eq!(body["data"]["period"], serde_json::json!("fev"));
}

#[tokio::test]
async fn the_team_answers_the_score_and_the_nulls() {
    let (app, tokens) = app(Relatorios::novo());

    let (status, body) = chamar(app, "GET", "/reports/team", Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let linhas = body["data"].as_array().unwrap();

    assert_eq!(linhas.len(), 2);
    assert_eq!(linhas[0]["roleName"], serde_json::json!("owner"));
    assert_eq!(linhas[0]["tasks"], serde_json::json!(2));
    assert_eq!(linhas[0]["tasksDone"], serde_json::json!(1));
    assert_eq!(linhas[0]["tasksOpen"], serde_json::json!(1));
    assert_eq!(linhas[0]["tasksOverdue"], serde_json::json!(1));
    assert_eq!(linhas[0]["score"], serde_json::json!(50));
    assert_eq!(linhas[0]["messages"], serde_json::json!(1));
    assert_eq!(linhas[0]["commits"], serde_json::Value::Null);
}

#[tokio::test]
async fn the_financial_series_and_the_expenses_are_the_same_as_the_nest() {
    let (app, tokens) = app(Relatorios::novo());
    let autorizacao = token(&tokens, DONO);
    let app = app.clone();

    let (status, body) = chamar(app.clone(), "GET", "/reports/financial", Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    let serie = body["data"].as_array().unwrap();

    assert_eq!(serie.len(), 2);
    assert_eq!(serie[0]["month"], serde_json::json!("nov. de 26"));
    assert_eq!(serie[0]["revenue"], serde_json::json!(1001));
    assert_eq!(serie[1]["profit"], serde_json::json!(2000));

    let (status, body) = chamar(app, "GET", "/reports/expenses", Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"][0]["category"], serde_json::json!("Infra"));
    assert_eq!(body["data"][0]["val"], serde_json::json!(500));
    assert_eq!(body["data"][0]["pct"], serde_json::json!(67));
}

#[tokio::test]
async fn the_activity_covers_seven_days_and_the_nps_is_the_last_survey() {
    let (app, tokens) = app(Relatorios::novo());
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(app.clone(), "GET", "/reports/activity", Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    let dias = body["data"].as_array().unwrap();

    assert_eq!(dias.len(), 7);
    assert_eq!(dias[6]["tasks"], serde_json::json!(3));
    assert_eq!(dias[6]["completed"], serde_json::json!(1));
    assert_eq!(dias[6]["messages"], serde_json::json!(1));
    assert_eq!(dias[6]["commits"], serde_json::Value::Null);

    let (status, body) = chamar(app, "GET", "/reports/nps", Some(&autorizacao)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["score"], serde_json::json!(74));
    assert_eq!(body["data"]["respondents"], serde_json::json!(12));
    assert_eq!(body["data"]["distribution"], serde_json::Value::Null);
}

#[tokio::test]
async fn the_full_report_brings_the_seven_blocks_in_one_answer() {
    let (app, tokens) = app(Relatorios::novo());

    let (status, body) = chamar(app, "GET", "/reports", Some(&token(&tokens, DONO))).await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    let blocos: Vec<&str> = dados
        .as_object()
        .unwrap()
        .keys()
        .map(String::as_str)
        .collect();

    // O  guarda as chaves em ordem alfabética; o corpo sai na ordem do struct.
    let mut esperado = vec![
        "overview",
        "team",
        "financial",
        "expenses",
        "activity",
        "nps",
        "operations",
    ];
    esperado.sort_unstable();

    assert_eq!(blocos, esperado);
    assert_eq!(dados["operations"]["uptime"], serde_json::Value::Null);
    assert_eq!(dados["overview"]["kpis"]["mrr"], serde_json::json!(3501));
    assert_eq!(dados["financial"].as_array().unwrap().len(), 2);
}

#[tokio::test]
async fn a_report_without_the_permission_is_403_and_without_a_session_is_401() {
    let (app, tokens) = app(Relatorios::novo());

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/reports",
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão: view:finance_reports")
    );

    let (status, _) = chamar(app, "GET", "/reports/overview", None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
