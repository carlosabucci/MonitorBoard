//! Rotas de convite: sete caminhos, nenhuma regra de negócio aqui.

use axum::Router;
use axum::extract::rejection::JsonRejection;
use axum::extract::{FromRef, Json, Path, State};
use axum::routing::{delete, get};
use monitorboard_auth::{Authenticator, Requirement};
use monitorboard_domain::RoleName;
use monitorboard_http::auth::{CurrentUser, require};
use monitorboard_http::envelope::{ApiResponse, Created};
use monitorboard_http::error::ApiError;
use serde_json::{Value, json};
use time::OffsetDateTime;

use crate::dto::{GeneratedResponse, InviteResponse, RevokeRequest, StatsResponse};
use crate::modules::CorpoInvalido;
use crate::modules::invites::dto::{self, GenerateRequest};
use crate::service::{InviteError, InvitesService};

/// O que a rota de convite exige: `@Roles('admin')`, com o `owner` sempre passando.
fn admin() -> Requirement {
    Requirement::roles([RoleName::Admin])
}

impl FromRef<InvitesService> for Authenticator {
    fn from_ref(service: &InvitesService) -> Self {
        service
            .authenticator()
            .cloned()
            .unwrap_or_else(|| panic!("servico de convites sem autenticador"))
    }
}

/// Routes of the service, ready to be nested under `/api/v1`.
pub fn router(service: InvitesService) -> Router {
    Router::new()
        .route("/invites", get(list).post(generate))
        .route("/invites/stats", get(stats))
        .route("/invites/revoke", delete(revoke))
        .route("/invites/revoke-all", delete(revoke_all))
        .route("/invites/cleanup", delete(cleanup))
        .route("/invites/{code}", get(find))
        .with_state(service)
}

async fn generate(
    State(service): State<InvitesService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<GenerateRequest>, JsonRejection>,
) -> Result<Created<GeneratedResponse>, ApiError> {
    require(&user, &admin())?;
    let pedido = dto::generate_request(corpo).map_err(CorpoInvalido::into_api)?;
    let agora = OffsetDateTime::now_utc();

    let convite = service
        .generate(
            pedido.expires_in_hours.unwrap_or(dto::DEFAULT_HOURS),
            pedido.note,
            &user.id,
            agora,
        )
        .await
        .map_err(|erro| invite_error(&erro))?;

    Ok(Created::new(GeneratedResponse {
        code: convite.code,
        expires_at: monitorboard_http::time::iso8601(convite.expires_at),
        note: convite.note,
        created_at: monitorboard_http::time::iso8601(convite.created_at),
    }))
}

async fn list(
    State(service): State<InvitesService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Vec<InviteResponse>>, ApiError> {
    require(&user, &admin())?;
    let agora = OffsetDateTime::now_utc();

    let convites = service.list().await.map_err(|erro| invite_error(&erro))?;

    Ok(ApiResponse::new(
        convites
            .iter()
            .map(|registro| InviteResponse::from_record(registro, agora))
            .collect(),
    ))
}

async fn stats(
    State(service): State<InvitesService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<StatsResponse>, ApiError> {
    require(&user, &admin())?;

    let numeros = service
        .stats(OffsetDateTime::now_utc())
        .await
        .map_err(|erro| invite_error(&erro))?;

    Ok(ApiResponse::new(numeros.into()))
}

async fn find(
    State(service): State<InvitesService>,
    CurrentUser(user): CurrentUser,
    Path(code): Path<String>,
) -> Result<ApiResponse<InviteResponse>, ApiError> {
    require(&user, &admin())?;

    let registro = service
        .find(&code)
        .await
        .map_err(|erro| invite_error(&erro))?;

    Ok(ApiResponse::new(InviteResponse::from_record(
        &registro,
        OffsetDateTime::now_utc(),
    )))
}

async fn revoke(
    State(service): State<InvitesService>,
    CurrentUser(user): CurrentUser,
    corpo: Result<Json<RevokeRequest>, JsonRejection>,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &admin())?;
    let pedido = dto::revoke_request(corpo).map_err(CorpoInvalido::into_api)?;

    let mensagem = service
        .revoke(&pedido.code, &user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| invite_error(&erro))?;

    Ok(ApiResponse::new(json!({ "message": mensagem })))
}

async fn revoke_all(
    State(service): State<InvitesService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &admin())?;

    let quantos = service
        .revoke_all(&user.id, OffsetDateTime::now_utc())
        .await
        .map_err(|erro| invite_error(&erro))?;

    Ok(ApiResponse::new(json!({
        "message": format!("{quantos} código(s) ativo(s) revogado(s)"),
    })))
}

async fn cleanup(
    State(service): State<InvitesService>,
    CurrentUser(user): CurrentUser,
) -> Result<ApiResponse<Value>, ApiError> {
    require(&user, &admin())?;

    let quantos = service
        .cleanup(OffsetDateTime::now_utc())
        .await
        .map_err(|erro| invite_error(&erro))?;

    Ok(ApiResponse::new(json!({
        "message": format!("{quantos} código(s) expirado(s) removido(s)"),
    })))
}

/// Falha do módulo virando resposta: 404 para código, 400 para estado, 409 para corrida.
fn invite_error(error: &InviteError) -> ApiError {
    match error {
        InviteError::Store(_) => ApiError::unavailable("Banco de dados indisponível"),
        InviteError::NotFound => {
            ApiError::new(axum::http::StatusCode::NOT_FOUND, error.to_string())
        }
        InviteError::Duplicate => {
            ApiError::new(axum::http::StatusCode::CONFLICT, error.to_string())
        }
        InviteError::AlreadyUsed | InviteError::AlreadyRevoked | InviteError::InvalidHours(_) => {
            ApiError::new(axum::http::StatusCode::BAD_REQUEST, error.to_string())
        }
    }
}
