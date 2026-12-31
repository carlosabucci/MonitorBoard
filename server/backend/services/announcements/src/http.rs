//! Rotas de comunicados: lista, detalhe, publicação, edição e remoção.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, State};
use axum::routing::get;
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::Permission;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::Value;
use time::OffsetDateTime;

use crate::dto::{AnnouncementAusente, AnnouncementDetail, AnnouncementResponse, TemplateResponse};
use crate::service::{AnnouncementError, AnnouncementService};

/// O estado das rotas: as regras e quem lê o token.
#[derive(Clone)]
pub struct AnnouncementsState {
    service: AnnouncementService,
    authenticator: Authenticator,
}

impl AnnouncementsState {
    /// Junta as regras e o autenticador.
    #[must_use]
    pub fn new(service: AnnouncementService, authenticator: Authenticator) -> Self {
        Self {
            service,
            authenticator,
        }
    }
}

impl FromRef<AnnouncementsState> for Authenticator {
    fn from_ref(state: &AnnouncementsState) -> Self {
        state.authenticator.clone()
    }
}

impl FromRef<AnnouncementsState> for AnnouncementService {
    fn from_ref(state: &AnnouncementsState) -> Self {
        state.service.clone()
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(state: AnnouncementsState) -> Router {
    Router::new()
        .route("/announcements", get(list).post(create))
        .route(
            "/announcements/templates",
            get(templates).post(create_template),
        )
        .route(
            "/announcements/templates/{id}",
            axum::routing::patch(update_template).delete(remove_template),
        )
        .route(
            "/announcements/{id}",
            get(find).patch(update).delete(remove),
        )
        .with_state(state)
}

/// A permissão que o `@Permissions('create:announcement')` do Nest exige.
fn publicar() -> Requirement {
    Requirement::permissions([Permission::CreateAnnouncement])
}

/// A permissão que o `@Permissions('delete:any')` do Nest exige na remoção.
fn remover() -> Requirement {
    Requirement::permissions([Permission::DeleteAny])
}

async fn list(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<AnnouncementResponse>>, ApiError> {
    require(&user, &Requirement::none())?;

    let comunicados = service
        .list()
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(ApiResponse::new(
        comunicados
            .iter()
            .map(AnnouncementResponse::from)
            .collect::<Vec<_>>(),
    ))
}

async fn find(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<AnnouncementDetail>, ApiError> {
    require(&user, &Requirement::none())?;

    let comunicado = service
        .find(&id)
        .await
        .map_err(|erro| announcements_error(&erro))?;

    // O `TransformInterceptor` do Nest troca o `null` do `findUnique` por `{}`:
    // é isso que o app recebe quando o id não existe.
    Ok(ApiResponse::new(match comunicado {
        Some(comunicado) => {
            AnnouncementDetail::Encontrado(Box::new(AnnouncementResponse::from(&comunicado)))
        }
        None => AnnouncementDetail::Ausente(AnnouncementAusente {}),
    }))
}

async fn create(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<AnnouncementResponse>, ApiError> {
    require(&user, &publicar())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let comunicado = service
        .create(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(Created::new(AnnouncementResponse::from(&comunicado)))
}

async fn update(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<AnnouncementResponse>, ApiError> {
    require(&user, &publicar())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let comunicado = service
        .update(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(ApiResponse::new(AnnouncementResponse::from(&comunicado)))
}

async fn remove(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &remover())?;

    let mensagem = service
        .remove(&id)
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}

/// Falha do módulo virando resposta: 404 para comunicado, 400 para corpo, 503 para banco.
fn announcements_error(error: &AnnouncementError) -> ApiError {
    match error {
        AnnouncementError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        AnnouncementError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        AnnouncementError::Invalid(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}

/// Corpo que não é JSON.
fn invalid_body() -> ApiError {
    ApiError::new(axum::http::StatusCode::BAD_REQUEST, "Corpo invalido")
}

/// A permissão das rotas de modelo: quem publica comunicado é quem escreve modelo.
///
/// Isso resolve também o cuidado de vazamento do público: a lista de modelos é material de
/// quem escreve, e quem não publica não a lê.
fn modelar() -> Requirement {
    publicar()
}

async fn templates(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<TemplateResponse>>, ApiError> {
    require(&user, &modelar())?;

    let modelos = service
        .templates()
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(ApiResponse::new(
        modelos.iter().map(TemplateResponse::from).collect(),
    ))
}

async fn create_template(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<Created<TemplateResponse>, ApiError> {
    require(&user, &modelar())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let modelo = service
        .create_template(&corpo, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(Created::new(TemplateResponse::from(&modelo)))
}

async fn update_template(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    corpo: Result<Json<Value>, JsonRejection>,
) -> Result<ApiResponse<TemplateResponse>, ApiError> {
    require(&user, &modelar())?;
    let Json(corpo) = corpo.map_err(|_erro| invalid_body())?;

    let modelo = service
        .update_template(&id, &corpo, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(ApiResponse::new(TemplateResponse::from(&modelo)))
}

async fn remove_template(
    State(service): State<AnnouncementService>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &modelar())?;

    let mensagem = service
        .remove_template(&id)
        .await
        .map_err(|erro| announcements_error(&erro))?;

    Ok(ApiResponse::new(serde_json::json!({ "message": mensagem })))
}
