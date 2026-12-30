//! As rotas de finanças, exercitadas por HTTP de verdade contra um `Router`.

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
    Account, AccountStatus, AuditEntry, CurrentSession, FinanceRepository, FinanceStoreError,
    FinanceTransaction, Invite, LoginHistoryEntry, NewTransaction, NewUser, PayrollUser, RoleName,
    TransactionChange, TransactionPage, TransactionQuery, TransactionType, User, UserProfile,
    UserRepository, UserStoreError,
};
use monitorboard_finance::{FinanceService, FinanceState, router};
use serde_json::Value;
use time::OffsetDateTime;
use tower::ServiceExt;

type Resposta<T> = Pin<Box<dyn Future<Output = Result<T, FinanceStoreError>> + Send>>;
type Conta<T> = Pin<Box<dyn Future<Output = Result<T, UserStoreError>> + Send>>;

const SEGREDO: &str = "segredo-de-teste-com-mais-de-32-caracteres";
const DONO: &str = "11111111-1111-4111-8111-111111111111";
const ADMIN: &str = "22222222-2222-4222-8222-222222222222";
const FUNCIONARIA: &str = "44444444-4444-4444-8444-444444444444";
const LANCAMENTO: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

/// Finanças em memória.
#[derive(Default)]
struct Financas {
    linhas: Mutex<Vec<FinanceTransaction>>,
}

impl Financas {
    fn com(linhas: Vec<FinanceTransaction>) -> Arc<Self> {
        Arc::new(Self {
            linhas: Mutex::new(linhas),
        })
    }
}

impl FinanceRepository for Financas {
    fn list(&self) -> Resposta<Vec<FinanceTransaction>> {
        let mut linhas = self.linhas.lock().unwrap().clone();
        linhas.sort_by_key(|linha| std::cmp::Reverse(linha.date));

        Box::pin(async move { Ok(linhas) })
    }

    fn page(&self, query: TransactionQuery) -> Resposta<TransactionPage> {
        let linhas: Vec<FinanceTransaction> = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .filter(|linha| {
                query
                    .transaction_type
                    .is_none_or(|tipo| tipo == linha.transaction_type)
            })
            .cloned()
            .collect();

        let total = i64::try_from(linhas.len()).unwrap_or(0);
        let inicio = usize::try_from((query.page - 1) * query.limit).unwrap_or(0);
        let rows = linhas
            .into_iter()
            .skip(inicio)
            .take(usize::try_from(query.limit).unwrap_or(0))
            .collect();

        Box::pin(async move { Ok(TransactionPage { rows, total }) })
    }

    fn find(&self, id: &str) -> Resposta<Option<FinanceTransaction>> {
        let lancamento = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .find(|linha| linha.id == id)
            .cloned();

        Box::pin(async move { Ok(lancamento) })
    }

    fn create(&self, novo: NewTransaction, now: OffsetDateTime) -> Resposta<FinanceTransaction> {
        let lancamento = FinanceTransaction {
            id: LANCAMENTO.to_owned(),
            description: novo.description,
            amount: novo.amount,
            transaction_type: novo.transaction_type,
            category: novo.category,
            tag: novo.tag,
            tag_color: novo.tag_color,
            status: novo.status,
            date: novo.date,
            created_by_id: Some(novo.created_by_id),
            created_at: now,
        };

        self.linhas.lock().unwrap().push(lancamento.clone());

        Box::pin(async move { Ok(lancamento) })
    }

    fn update(
        &self,
        id: &str,
        change: TransactionChange,
        _now: OffsetDateTime,
    ) -> Resposta<FinanceTransaction> {
        let mut linhas = self.linhas.lock().unwrap();

        let Some(lancamento) = linhas.iter_mut().find(|linha| linha.id == id) else {
            return Box::pin(async { Err(FinanceStoreError::NotFound) });
        };

        if let Some(description) = change.description {
            lancamento.description = description;
        }
        if let Some(amount) = change.amount {
            lancamento.amount = amount;
        }
        if let Some(category) = change.category {
            lancamento.category = category;
        }
        if let Some(status) = change.status {
            lancamento.status = Some(status);
        }

        let novo = lancamento.clone();

        Box::pin(async move { Ok(novo) })
    }

    fn delete(&self, id: &str) -> Resposta<()> {
        self.linhas.lock().unwrap().retain(|linha| linha.id != id);

        Box::pin(async { Ok(()) })
    }

    fn categories(&self) -> Resposta<Vec<String>> {
        let mut categorias: Vec<String> = self
            .linhas
            .lock()
            .unwrap()
            .iter()
            .map(|linha| linha.category.clone())
            .collect();
        categorias.sort();
        categorias.dedup();

        Box::pin(async move { Ok(categorias) })
    }

    fn payroll_users(&self) -> Resposta<Vec<PayrollUser>> {
        Box::pin(async {
            Ok(vec![
                folha_de(DONO, "owner", "Diretoria"),
                folha_de(FUNCIONARIA, "employee", "Produto"),
            ])
        })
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

fn folha_de(id: &str, role: &str, dept: &str) -> PayrollUser {
    PayrollUser {
        id: id.to_owned(),
        name: "Quem Entra".to_owned(),
        initials: "QE".to_owned(),
        dept: dept.to_owned(),
        role: role.to_owned(),
        avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
        created_at: time::macros::datetime!(2025-03-04 12:00 UTC),
    }
}

fn lancamento(
    id: &str,
    valor: f64,
    tipo: TransactionType,
    categoria: &str,
    dia: OffsetDateTime,
) -> FinanceTransaction {
    FinanceTransaction {
        id: id.to_owned(),
        description: "Lançamento".to_owned(),
        amount: valor,
        transaction_type: tipo,
        category: categoria.to_owned(),
        tag: "Geral".to_owned(),
        tag_color: "var(--blue)".to_owned(),
        status: None,
        date: dia,
        created_by_id: Some(DONO.to_owned()),
        created_at: dia,
    }
}

fn app(financas: Arc<Financas>) -> (Router, Arc<AccessTokens>) {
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

    let estado = FinanceState::new(
        FinanceService::new(financas),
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

fn amostra() -> Vec<FinanceTransaction> {
    vec![
        lancamento(
            "11111111-1111-4111-8111-111111111111",
            1000.5,
            TransactionType::Revenue,
            "Vendas",
            time::macros::datetime!(2026-11-10 12:00 UTC),
        ),
        lancamento(
            "22222222-2222-4222-8222-222222222222",
            2500.0,
            TransactionType::Revenue,
            "Vendas",
            time::macros::datetime!(2026-12-10 12:00 UTC),
        ),
        lancamento(
            "33333333-3333-4333-8333-333333333333",
            500.25,
            TransactionType::Expense,
            "Infra",
            time::macros::datetime!(2026-12-11 12:00 UTC),
        ),
        lancamento(
            "44444444-4444-4444-8444-444444444444",
            250.0,
            TransactionType::Expense,
            "Marketing",
            time::macros::datetime!(2026-11-12 12:00 UTC),
        ),
    ]
}

#[tokio::test]
async fn the_overview_answers_the_kpis_and_the_labels_the_screen_reads() {
    let (app, tokens) = app(Financas::com(amostra()));

    let (status, body) = chamar(
        app,
        "GET",
        "/finances/overview",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let dados = &body["data"];

    assert_eq!(dados["kpis"]["mrr"], serde_json::json!(3501));
    assert_eq!(dados["kpis"]["arr"], serde_json::json!(42006));
    assert_eq!(dados["kpis"]["expenses"], serde_json::json!(750));
    assert_eq!(dados["kpis"]["profit"], serde_json::json!(2750));
    assert_eq!(dados["kpis"]["profitMargin"], serde_json::json!(79));

    assert_eq!(
        dados["byCategory"][0]["category"],
        serde_json::json!("Infra")
    );
    assert_eq!(dados["byCategory"][0]["val"], serde_json::json!(500));
    assert_eq!(dados["byCategory"][0]["pct"], serde_json::json!(67));

    let primeiro = &dados["transactions"][0];
    assert_eq!(primeiro["date"], serde_json::json!("11 de dez."));
    assert_eq!(
        primeiro["rawDate"],
        serde_json::json!("2026-12-11T12:00:00.000Z")
    );
    assert_eq!(primeiro["val"], serde_json::json!("−R$ 500"));
    assert_eq!(primeiro["amount"], serde_json::json!(500.25));
}

#[tokio::test]
async fn the_trend_answers_every_month_with_a_transaction() {
    let (app, tokens) = app(Financas::com(amostra()));

    let (status, body) = chamar(
        app,
        "GET",
        "/finances/trend",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let serie = body["data"].as_array().unwrap();

    assert_eq!(serie.len(), 2);
    assert_eq!(serie[0]["month"], serde_json::json!("nov. de 26"));
    assert_eq!(serie[0]["revenue"], serde_json::json!(1001));
    assert_eq!(serie[0]["expenses"], serde_json::json!(250));
    assert_eq!(serie[1]["profit"], serde_json::json!(2000));
}

#[tokio::test]
async fn the_payroll_needs_the_permission_and_computes_the_cost_from_the_id() {
    let (app, tokens) = app(Financas::com(amostra()));

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/finances/payroll",
        None,
        Some(&token(&tokens, FUNCIONARIA)),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(
        body["message"],
        serde_json::json!("Sem permissão: view:payroll")
    );

    let (status, body) = chamar(
        app,
        "GET",
        "/finances/payroll",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let membros = body["data"]["members"].as_array().unwrap();

    assert_eq!(membros.len(), 2);
    assert_eq!(membros[0]["salary"], serde_json::json!(30098));
    assert_eq!(membros[0]["hireDate"], serde_json::json!("2025-03-04"));
    assert_eq!(membros[0]["costCenter"], serde_json::json!("DIR-001"));
    assert_eq!(body["data"]["summary"]["headcount"], serde_json::json!(2));
}

#[tokio::test]
async fn the_health_answers_null_runway_without_expenses() {
    let (app, tokens) = app(Financas::com(vec![lancamento(
        "11111111-1111-4111-8111-111111111111",
        1000.0,
        TransactionType::Revenue,
        "Vendas",
        time::macros::datetime!(2026-12-10 12:00 UTC),
    )]));

    let (status, body) = chamar(
        app,
        "GET",
        "/finances/health",
        None,
        Some(&token(&tokens, DONO)),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["runway"], serde_json::Value::Null);
    assert_eq!(body["data"]["margin"], serde_json::json!(100));
    // A folha do fake é maior que a receita, então a nota cai para o piso 0.
    assert_eq!(body["data"]["healthScore"], serde_json::json!(0));
}

#[tokio::test]
async fn the_transaction_list_paginates_and_filters() {
    let (app, tokens) = app(Financas::com(amostra()));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/finances/transactions?limit=2&page=1",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["total"], serde_json::json!(4));
    assert_eq!(body["data"]["pages"], serde_json::json!(2));
    assert_eq!(body["data"]["data"].as_array().unwrap().len(), 2);

    let (status, body) = chamar(
        app.clone(),
        "GET",
        "/finances/transactions?type=revenue",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["total"], serde_json::json!(2));

    let (status, body) = chamar(
        app,
        "GET",
        "/finances/transactions?page=abc",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("page precisa ser um número inteiro")
    );
}

#[tokio::test]
async fn the_payment_status_accepts_only_paid_or_pending() {
    let (app, tokens) = app(Financas::com(Vec::new()));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/finances/transactions",
        Some(serde_json::json!({
            "description": "Contrato",
            "amount": 42000,
            "type": "revenue",
            "date": "2026-12-27",
            "status": "paid",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["status"], serde_json::json!("paid"));

    for invalido in ["Pago", "atrasado", ""] {
        let (status, body) = chamar(
            app.clone(),
            "POST",
            "/finances/transactions",
            Some(serde_json::json!({
                "description": "x",
                "amount": 10,
                "type": "expense",
                "status": invalido,
            })),
            Some(&autorizacao),
        )
        .await;

        assert_eq!(status, StatusCode::BAD_REQUEST, "aceitou {invalido:?}");
        assert_eq!(
            body["message"],
            serde_json::json!("Estado de pagamento invalido")
        );
    }
}

#[tokio::test]
async fn creating_answers_201_with_the_defaults_and_refuses_a_negative_amount() {
    let (app, tokens) = app(Financas::com(Vec::new()));
    let autorizacao = token(&tokens, DONO);

    let (status, body) = chamar(
        app.clone(),
        "POST",
        "/finances/transactions",
        Some(serde_json::json!({
            "description": "Venda",
            "amount": 1500.5,
            "type": "revenue",
            "date": "2026-12-29",
        })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(body["data"]["category"], serde_json::json!("Geral"));
    assert_eq!(body["data"]["tagColor"], serde_json::json!("var(--blue)"));
    assert_eq!(body["data"]["amount"], serde_json::json!(1500.5));
    assert_eq!(body["data"]["val"], serde_json::json!("+R$ 1.501"));

    let (status, body) = chamar(
        app,
        "POST",
        "/finances/transactions",
        Some(serde_json::json!({ "description": "x", "amount": -10, "type": "expense" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        body["message"],
        serde_json::json!("Valor deve ser maior que zero")
    );
}

#[tokio::test]
async fn editing_and_removing_answer_the_nest_messages() {
    let (app, tokens) = app(Financas::com(amostra()));
    let autorizacao = token(&tokens, DONO);
    let alvo = "11111111-1111-4111-8111-111111111111";

    let (status, body) = chamar(
        app.clone(),
        "PATCH",
        &format!("/finances/transactions/{alvo}"),
        Some(serde_json::json!({ "amount": 2000, "category": "Serviços" })),
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["amount"], serde_json::json!(2000));
    assert_eq!(body["data"]["category"], serde_json::json!("Serviços"));

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        &format!("/finances/transactions/{alvo}"),
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["data"]["message"],
        serde_json::json!("Transação removida com sucesso")
    );

    let (status, body) = chamar(
        app.clone(),
        "DELETE",
        "/finances/transactions/00000000-0000-4000-8000-0000000000aa",
        None,
        Some(&autorizacao),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body["message"],
        serde_json::json!("Transação não encontrada")
    );

    let (status, body) = chamar(
        app,
        "DELETE",
        "/finances/transactions/nao-e-uuid",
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
async fn a_request_without_a_session_is_401() {
    let (app, _tokens) = app(Financas::com(Vec::new()));

    let (status, _) = chamar(app, "GET", "/finances/overview", None, None).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
