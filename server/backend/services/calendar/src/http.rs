//! Rotas de calendário: lista, criação, edição e remoção.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, State};
use axum::response::IntoResponse;
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::uuid_like;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::CalendarEventResponse;
use crate::service::{CalendarError, CalendarService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct CalendarState {
    service: CalendarService,
    authenticator: Authenticator,
}

impl CalendarState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: CalendarService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<CalendarState> for Authenticator {
    fn from_ref(state: &CalendarState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<CalendarState> for CalendarService {
    fn from_ref(state: &CalendarState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: CalendarState) -> Router {
    Router::new()
        .route("/calendar/events", get(list).post(create))
        .route(
            "/calendar/feed",
            axum::routing::post(create_feed).delete(revoke_feed),
        )
        // O feed em si: sem sessão, porque quem assina é o Google Calendar ou o Outlook.
        .route("/calendar/feed/{arquivo}", get(feed))
        .route(
            "/calendar/events/{id}",
            axum::routing::patch(update).delete(remove),
        )
        .with_state(state)
}

async fn list(
    State(service): State<CalendarService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<CalendarEventResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let eventos = service
        .list(&user.id)
        .await
        .map_err(|erro| calendar_error(&erro))?;

    Ok(ApiResponse::new(
        eventos
            .iter()
            .map(CalendarEventResponse::from)
            .collect::<Vec<_>>(),
    ))
}

async fn create(
    State(service): State<CalendarService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<CalendarEventResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let evento = service
        .create(&corpo, &user, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| calendar_error(&erro))?;

    Ok(Created::new(CalendarEventResponse::from(&evento)))
}

async fn update(
    State(service): State<CalendarService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<CalendarEventResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let id = uuid_path(&id)?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let evento = service
        .update(&id, &corpo, &user, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| calendar_error(&erro))?;

    Ok(ApiResponse::new(CalendarEventResponse::from(&evento)))
}

async fn remove(
    State(service): State<CalendarService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &Requirement::none())?;
    let id = uuid_path(&id)?;

    let mensagem = service
        .remove(&id, &user, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| calendar_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

/// Falha do módulo virando resposta: 404, 403 para quem não pode, 400 para corpo, 503
/// para banco.
fn calendar_error(error: &CalendarError) -> ApiError {
    match error {
        CalendarError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        CalendarError::NotFound | CalendarError::FeedNotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        CalendarError::ForbiddenEdit | CalendarError::ForbiddenRemove => {
            ApiError::forbidden(error.to_string())
        }
        CalendarError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// O id do caminho, como o `ParseUUIDPipe` do Nest: fora do formato é 400.
fn uuid_path(id: &str) -> Result<String, ApiError> {
    if uuid_like(id) {
        Ok(id.to_owned())
    } else {
        Err(ApiError::new(
            axum::http::StatusCode::BAD_REQUEST,
            "Validation failed (uuid is expected)",
        ))
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}

/// O endereço público desta requisição, para montar a URL do feed.
///
/// Vem do `Host` e do `X-Forwarded-Proto`: o processo não tem uma URL pública configurada,
/// e o endereço que o cliente assina tem de ser o mesmo por onde ele chegou. Atrás de proxy
/// o esquema chega no cabeçalho; sem ele, https, que é como a API é servida.
fn base_url(cabecalhos: &axum::http::HeaderMap) -> String {
    let host = cabecalhos
        .get(axum::http::header::HOST)
        .and_then(|valor| valor.to_str().ok())
        .unwrap_or("localhost");

    let esquema = cabecalhos
        .get("x-forwarded-proto")
        .and_then(|valor| valor.to_str().ok())
        .unwrap_or("https");

    format!("{esquema}://{host}")
}

async fn create_feed(
    State(service): State<CalendarService>,
    CurrentUser(user): CurrentUser,
    cabecalhos: axum::http::HeaderMap,
) -> Result<Created<crate::dto::FeedResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let (feed, url) = service
        .feed_url(&user.id, &base_url(&cabecalhos), OffsetDateTime::now_utc())
        .await
        .map_err(|erro| calendar_error(&erro))?;

    Ok(Created::new(crate::dto::FeedResponse {
        url,
        created_at: monitorboard_http::time::iso8601(feed.created_at),
    }))
}

async fn revoke_feed(
    State(service): State<CalendarService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &Requirement::none())?;

    let existia = service
        .revoke_feed(&user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| calendar_error(&erro))?;

    if !existia {
        return Err(calendar_error(&CalendarError::FeedNotFound));
    }

    Ok(ApiResponse::new(
        serde_json::json!({ "message": "Feed revogado" }),
    ))
}

async fn feed(
    State(service): State<CalendarService>,
    Path(arquivo): Path<String>,
) -> Result<axum::response::Response, ApiError> {
    // A extensão faz parte do endereço que os clientes esperam; sem ela não é feed.
    let token = arquivo
        .strip_suffix(".ics")
        .ok_or_else(|| calendar_error(&CalendarError::FeedNotFound))?;

    let corpo = service
        .feed(token, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| calendar_error(&erro))?;

    // `no-store` porque o conteúdo é o calendário de uma pessoa: cache intermediário
    // guardaria o feed de alguém num endereço que não pede sessão.
    Ok((
        [
            (
                axum::http::header::CONTENT_TYPE,
                "text/calendar; charset=utf-8",
            ),
            (axum::http::header::CACHE_CONTROL, "no-store"),
        ],
        corpo,
    )
        .into_response())
}
