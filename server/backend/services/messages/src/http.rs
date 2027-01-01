//! Rotas de mensagem: caixa de entrada, enviadas, envio, broadcast e estado da linha.

use axum::Router;
use axum::extract::Query;
use axum::extract::rejection::{JsonRejection, QueryRejection};
use axum::extract::{FromRef, Json, Path, State};
use axum::http::StatusCode;
use axum::routing::{get, patch, post};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde::Deserialize;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{InboxResponse, MessageDetailResponse, MessageResponse, SentResponse};
use crate::service::{LIMITE_DA_CAIXA, MessageError, MessageService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct MessagesState {
    service: MessageService,
    authenticator: Authenticator,
}

impl MessagesState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: MessageService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<MessagesState> for Authenticator {
    fn from_ref(state: &MessagesState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<MessagesState> for MessageService {
    fn from_ref(state: &MessagesState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: MessagesState) -> Router {
    Router::new()
        .route("/messages/inbox", get(inbox))
        .route("/messages/sent", get(sent))
        .route("/messages/unread-count", get(unread_count))
        .route("/messages/broadcast", post(broadcast))
        .route("/messages/{id}", get(find).delete(remove))
        .route("/messages", post(send))
        .route("/messages/{id}/read", patch(mark_read))
        .route("/messages/{id}/star", patch(toggle_star))
        .route("/messages/{id}/archive", patch(archive))
        .with_state(state)
}

/// O `@Permissions('manage:users')` do broadcast.
fn aviso_para_todos() -> Requirement {
    Requirement::permissions([Permission::ManageUsers])
}

/// `page` e `limit` da caixa, como o controller do Nest os lê.
#[derive(Debug, Deserialize)]
struct InboxQuery {
    /// Página pedida, começando em 1.
    page: Option<String>,
    /// Quantas linhas por página.
    limit: Option<String>,
}

async fn inbox(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    query: Result<Query<InboxQuery>, QueryRejection>,
) -> Result<ApiResponse<Vec<InboxResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let query = query
        .map_err(|_error| ApiError::new(StatusCode::BAD_REQUEST, "requisição inválida"))?
        .0;
    let page = inteiro(query.page.as_deref(), "page", 1, 1)?;
    let limit = inteiro(query.limit.as_deref(), "limit", LIMITE_DA_CAIXA, 1)?;

    let linhas = service
        .inbox(&user.id, OffsetDateTime::now_utc(), page, limit)
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(
        linhas.iter().map(InboxResponse::from).collect::<Vec<_>>(),
    ))
}

/// Lê um parâmetro que precisa ser inteiro, com a frase do `inteiro()` do Nest.
///
/// Ausente ou vazio usa o padrão; texto que não é inteiro é `400`; número abaixo do
/// mínimo também, porque `page=0` e `page=-1` são erro do cliente (#702), não a
/// primeira página.
fn inteiro(raw: Option<&str>, nome: &str, padrao: i64, minimo: i64) -> Result<i64, ApiError> {
    let bruto = raw.unwrap_or("").trim();

    if bruto.is_empty() {
        return Ok(padrao);
    }

    let numero = bruto.parse::<i64>().map_err(|_error| {
        ApiError::new(
            StatusCode::BAD_REQUEST,
            format!("{nome} precisa ser um número inteiro"),
        )
    })?;

    if numero < minimo {
        return Err(ApiError::new(
            StatusCode::BAD_REQUEST,
            format!("{nome} precisa ser no mínimo {minimo}"),
        ));
    }

    Ok(numero)
}

async fn sent(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<SentResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let linhas = service
        .sent(&user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(
        linhas.iter().map(SentResponse::from).collect::<Vec<_>>(),
    ))
}

async fn unread_count(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &Requirement::none())?;

    let count = service
        .unread_count(&user.id)
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "count": count })))
}

async fn find(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<MessageDetailResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let mensagem = service
        .find(&id, &user.id)
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(MessageDetailResponse::from(&mensagem)))
}

async fn send(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<MessageDetailResponse>, ApiError> {
    require(&user, &Requirement::none())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let mensagem = service
        .send(&user.id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(Created::new(MessageDetailResponse::from(&mensagem)))
}

async fn broadcast(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<MessageDetailResponse>, ApiError> {
    require(&user, &aviso_para_todos())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let mensagem = service
        .broadcast(&user.id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(Created::new(MessageDetailResponse::from(&mensagem)))
}

async fn mark_read(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let mensagem = service
        .mark_read(&id, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse::from(&mensagem.message)))
}

async fn toggle_star(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let mensagem = service
        .toggle_star(&id, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse::from(&mensagem.message)))
}

async fn archive(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<MessageResponse>, ApiError> {
    require(&user, &Requirement::none())?;

    let mensagem = service
        .archive(&id, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(MessageResponse::from(&mensagem.message)))
}

async fn remove(
    State(service): State<MessageService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &Requirement::none())?;

    let mensagem = service
        .remove(&id, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| messages_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

/// Falha do módulo virando resposta, com os status do Nest.
fn messages_error(error: &MessageError) -> ApiError {
    match error {
        MessageError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        MessageError::NotFound | MessageError::RecipientNotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        MessageError::Forbidden => {
            ApiError::new(axum::http::StatusCode::FORBIDDEN, error.to_string())
        }
        MessageError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}
