//! Rotas de relatório: o completo e os sete blocos.

use axum::Router;
use axum::extract::{FromRef, Query, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use std::collections::HashMap;

use crate::dto::{
    ActivityDayResponse, FinancialPointResponse, FullReportResponse, NpsResponse,
    OperationsResponse, OverviewResponse, SliceResponse, TeamMemberResponse,
};
use crate::service::{ReportError, ReportService, meses_da_query};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct ReportState {
    service: ReportService,
    authenticator: Authenticator,
}

impl ReportState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: ReportService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<ReportState> for Authenticator {
    fn from_ref(state: &ReportState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<ReportState> for ReportService {
    fn from_ref(state: &ReportState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: ReportState) -> Router {
    Router::new()
        .route("/reports", get(full))
        .route("/reports/overview", get(overview))
        .route("/reports/team", get(team))
        .route("/reports/financial", get(financial))
        .route("/reports/expenses", get(expenses))
        .route("/reports/activity", get(activity))
        .route("/reports/nps", get(nps))
        .route("/reports/operations", get(operations))
        .with_state(state)
}

/// A permissão que o `@Auth('view:finance_reports')` do Nest exige em todas as rotas.
fn relatorios() -> Requirement {
    Requirement::permissions([Permission::ViewFinanceReports])
}

async fn full(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<FullReportResponse>, ApiError> {
    require(&user, &relatorios())?;

    let periodo = filtro.get("period").map(String::as_str);

    Ok(ApiResponse::new(
        service
            .full(periodo)
            .await
            .map_err(|erro| report_error(&erro))?,
    ))
}

async fn overview(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<OverviewResponse>, ApiError> {
    require(&user, &relatorios())?;

    let periodo = filtro.get("period").map(String::as_str);

    Ok(ApiResponse::new(
        service
            .overview(periodo)
            .await
            .map_err(|erro| report_error(&erro))?,
    ))
}

async fn team(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<TeamMemberResponse>>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service.team().await.map_err(|erro| report_error(&erro))?,
    ))
}

async fn financial(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
    Query(filtro): Query<HashMap<String, String>>,
) -> Result<ApiResponse<Vec<FinancialPointResponse>>, ApiError> {
    require(&user, &relatorios())?;

    let meses = meses_da_query(filtro.get("months").map(String::as_str));

    Ok(ApiResponse::new(
        service
            .financial(meses)
            .await
            .map_err(|erro| report_error(&erro))?,
    ))
}

async fn expenses(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<SliceResponse>>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service
            .expenses()
            .await
            .map_err(|erro| report_error(&erro))?,
    ))
}

async fn activity(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<ActivityDayResponse>>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service
            .activity()
            .await
            .map_err(|erro| report_error(&erro))?,
    ))
}

async fn nps(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<NpsResponse>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(
        service.nps().await.map_err(|erro| report_error(&erro))?,
    ))
}

async fn operations(
    State(service): State<ReportService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<OperationsResponse>, ApiError> {
    require(&user, &relatorios())?;

    Ok(ApiResponse::new(service.operations()))
}

/// Falha do módulo virando resposta: só banco indisponível, porque o módulo só lê.
fn report_error(error: &ReportError) -> ApiError {
    match error {
        ReportError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
    }
}
