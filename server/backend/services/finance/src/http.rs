//! Rotas de finanças: os agregados, a lista paginada e a escrita dos lançamentos.

use std::collections::HashMap;

use axum::Router;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{FromRef, Json, Path, Query, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::{Permission, uuid_like};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{
    HealthResponse, OverviewResponse, PayrollResponse, SliceResponse, TransactionListResponse,
    TransactionResponse, TrendPointResponse,
};
use crate::service::{FinanceError, FinanceService, TREND_MONTHS};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct FinanceState {
    service: FinanceService,
    authenticator: Authenticator,
}

impl FinanceState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: FinanceService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<FinanceState> for Authenticator {
    fn from_ref(state: &FinanceState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<FinanceState> for FinanceService {
    fn from_ref(state: &FinanceState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: FinanceState) -> Router {
    Router::new()
        .route("/finances/overview", get(overview))
        .route("/finances/health", get(health))
        .route("/finances/trend", get(trend))
        .route("/finances/breakdown", get(breakdown))
        .route("/finances/categories", get(categories))
        .route("/finances/payroll", get(payroll))
        .route("/finances/transactions", get(transactions).post(create))
        .route(
            "/finances/transactions/{id}",
            axum::routing::patch(update).delete(remove),
        )
        .with_state(state)
}

/// A permissão que o `@Auth('view:finance_reports')` do Nest exige.
fn relatorios() -> Requirement {
    Requirement::permissions([Permission::ViewFinanceReports])
}

/// A permissão que o `@Permissions('view:payroll')` do Nest exige.
fn folha() -> Requirement {
    Requirement::permissions([Permission::ViewPayroll])
}

async fn overview(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<OverviewResponse>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service
            .overview()
            .await
            .map_err(|erro| finance_error(&erro))?,
    ))
}

async fn health(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<HealthResponse>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service
            .health()
            .await
            .map_err(|erro| finance_error(&erro))?,
    ))
}

async fn trend(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<TrendPointResponse>>, ApiError> {
    require(&user, &relatorios())?;

    let meses = match filtro.get("months").filter(|valor| !valor.is_empty()) {
        Some(valor) => valor
            .parse::<i64>()
            .map_err(|_erro| invalid("months precisa ser um número inteiro"))?,
        None => TREND_MONTHS,
    };

    Ok(ApiResponse::new(
        service
            .trend(meses)
            .await
            .map_err(|erro| finance_error(&erro))?,
    ))
}

async fn breakdown(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<SliceResponse>>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service
            .breakdown()
            .await
            .map_err(|erro| finance_error(&erro))?,
    ))
}

async fn categories(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<String>>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service
            .categories()
            .await
            .map_err(|erro| finance_error(&erro))?,
    ))
}

async fn payroll(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<PayrollResponse>, ApiError> {
    require(&user, &folha())?;

    Ok(ApiResponse::new(
        service
            .payroll()
            .await
            .map_err(|erro| finance_error(&erro))?,
    ))
}

async fn transactions(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
    filtro: Result<Query<HashMap<String, String>>, QueryRejection>,
) -> Result<ApiResponse<TransactionListResponse>, ApiError> {
    require(&user, &relatorios())?;
    let Query(filtro) = filtro.map_err(|_erro| invalid("Filtro invalido"))?;

    Ok(ApiResponse::new(
        service
            .transactions(&filtro)
            .await
            .map_err(|erro| finance_error(&erro))?,
    ))
}

async fn create(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<TransactionResponse>, ApiError> {
    require(&user, &folha())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let lancamento = service
        .create(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| finance_error(&erro))?;

    Ok(Created::new(lancamento))
}

async fn update(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<TransactionResponse>, ApiError> {
    require(&user, &folha())?;
    let id = uuid_path(&id)?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let lancamento = service
        .update(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| finance_error(&erro))?;

    Ok(ApiResponse::new(lancamento))
}

async fn remove(
    State(service): State<FinanceService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &folha())?;
    let id = uuid_path(&id)?;

    let mensagem = service
        .remove(&id)
        .await
        .map_err(|erro| finance_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

/// Falha do módulo virando resposta: 404 para lançamento, 400 para corpo, 503 para
/// banco.
fn finance_error(error: &FinanceError) -> ApiError {
    match error {
        FinanceError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        FinanceError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        FinanceError::Invalid(_) => invalid(&error.to_string()),
    }
}

/// Erro de cliente com a mensagem da regra.
fn invalid(mensagem: &str) -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, mensagem)
}

/// O id do caminho: fora do formato é 400, como o `ParseUUIDPipe` do Nest.
fn uuid_path(id: &str) -> Result<String, ApiError> {
    if uuid_like(id) {
        Ok(id.to_owned())
    } else {
        Err(invalid("Validation failed (uuid is expected)"))
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    invalid("Corpo invalido")
}
