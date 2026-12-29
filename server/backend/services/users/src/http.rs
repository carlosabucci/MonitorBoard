//! Rotas de pessoas: listagem, fila de aprovação, perfil, preferências e as ações
//! administrativas. Nenhuma regra de negócio mora aqui.

use axum::Router;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{FromRef, Json, Path, Query, State};
use axum::http::HeaderMap;
use axum::routing::{delete, get, patch};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::{PeopleQuery, Permission};
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::ApiResponse;
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::{Page, Paginated};
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{ListRequest, MessageResponse, PersonResponse, PreferencesResponse};
use crate::service::{PeopleError, PeopleService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct PeopleState {
    service: PeopleService,
    authenticator: Authenticator,
}

impl PeopleState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: PeopleService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<PeopleState> for Authenticator {
    fn from_ref(state: &PeopleState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<PeopleState> for PeopleService {
    fn from_ref(state: &PeopleState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: PeopleState) -> Router {
    Router::new()
        .route("/users", get(list))
        .route("/users/pending", get(pending))
        .route(
            "/users/me/preferences",
            get(preferences).patch(update_preferences),
        )
        .route("/users/me", delete(delete_own))
        .route("/users/{id}", get(find).patch(update).delete(remove))
        .route("/users/{id}/role", patch(assign_role))
        .route("/users/{id}/suspend", patch(suspend))
        .route("/users/{id}/restore", patch(restore))
        .with_state(state)
}

async fn list(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    query: Result<Query<ListRequest>, QueryRejection>,
) -> Result<ApiResponse<Paginated<PersonResponse>>, ApiError> {
    require(&user, &Requirement::none())?;
    let Query(pedido) = query.map_err(|_erro| invalid_query())?;
    let page = Page::new(pedido.page, pedido.limit);

    let resultado = service
        .list(PeopleQuery {
            page: page.page,
            limit: page.limit,
            search: pedido.search,
        })
        .await
        .map_err(|erro| people_error(&erro))?;

    let linhas = resultado
        .people
        .into_iter()
        .map(PersonResponse::summary)
        .collect::<Vec<_>>();

    Ok(ApiResponse::new(Paginated::new(
        linhas,
        page,
        resultado.total,
    )))
}

async fn pending(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<PersonResponse>>, ApiError> {
    require(&user, &Requirement::permissions([Permission::ManageRoles]))?;

    let fila = service
        .pending()
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(
        fila.into_iter().map(PersonResponse::summary).collect(),
    ))
}

async fn find(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<PersonResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let pessoa = service
        .find(&id)
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(PersonResponse::from(pessoa)))
}

async fn update(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<PersonResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;
    let ip = ip(&headers);

    let pessoa = service
        .update(&id, &corpo, &user.id, ip.as_deref())
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(PersonResponse::from(pessoa)))
}

async fn assign_role(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    headers: HeaderMap,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<PersonResponse>, ApiError> {
    require(&user, &Requirement::permissions([Permission::ManageRoles]))?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;
    let cargo = corpo
        .get("roleName")
        .and_then(Value::as_str)
        .ok_or_else(|| ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Cargo inválido"))?;
    let ip = ip(&headers);

    let pessoa = service
        .assign_role(&id, cargo, &user.id, ip.as_deref())
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(PersonResponse::from(pessoa)))
}

async fn suspend(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<ApiResponse<PersonResponse>, ApiError> {
    require(&user, &Requirement::permissions([Permission::ManageUsers]))?;
    let ip = ip(&headers);

    let pessoa = service
        .suspend(&id, &user.id, ip.as_deref())
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(PersonResponse::from(pessoa)))
}

async fn restore(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<ApiResponse<PersonResponse>, ApiError> {
    require(&user, &Requirement::permissions([Permission::ManageUsers]))?;
    let ip = ip(&headers);

    let pessoa = service
        .restore(&id, &user.id, ip.as_deref())
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(PersonResponse::from(pessoa)))
}

async fn remove(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    require(&user, &Requirement::permissions([Permission::DeleteAny]))?;
    let ip = ip(&headers);

    let mensagem = service
        .soft_delete(&id, &user.id, ip.as_deref(), OffsetDateTime::now_utc())
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse { message: mensagem }))
}

async fn delete_own(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    headers: HeaderMap,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    let ip = ip(&headers);

    let mensagem = service
        .delete_own(&user.id, ip.as_deref(), OffsetDateTime::now_utc())
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse { message: mensagem }))
}

async fn preferences(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<PreferencesResponse>, ApiError> {
    let preferencias = service
        .preferences(&user.id)
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(PreferencesResponse {
        preferences: preferencias,
    }))
}

async fn update_preferences(
    State(service): State<PeopleService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<PreferencesResponse>, ApiError> {
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let preferencias = service
        .update_preferences(&user.id, &corpo)
        .await
        .map_err(|erro| people_error(&erro))?;

    Ok(ApiResponse::new(PreferencesResponse {
        preferences: preferencias,
    }))
}

/// Falha do módulo virando resposta: 404 para conta, 403 para a própria conta,
/// 409 para o último owner, 400 para corpo.
fn people_error(error: &PeopleError) -> ApiError {
    match error {
        PeopleError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        PeopleError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        PeopleError::OwnRole | PeopleError::OwnSuspend | PeopleError::OwnDelete => {
            ApiError::forbidden(error.to_string())
        }
        PeopleError::LastOwner => {
            ApiError::new(axum::http::StatusCode::CONFLICT, error.to_string())
        }
        PeopleError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// IP de quem chamou, como o `@IpAddress()` do Nest lê.
fn ip(headers: &HeaderMap) -> Option<String> {
    headers
        .get("x-forwarded-for")
        .and_then(|valor| valor.to_str().ok())
        .and_then(|valor| valor.split(',').next())
        .map(|valor| valor.trim().to_owned())
        .filter(|valor| !valor.is_empty())
}

/// Query que não é query.
fn invalid_query() -> ApiError {
    ApiError::new(
        axum::http::StatusCode::BAD_REQUEST,
        "Parâmetros de busca inválidos",
    )
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
