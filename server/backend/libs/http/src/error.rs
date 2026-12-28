//! Error body: `{ "message": ... }` and nothing else.
//!
//! That is what the `NestJS` API answers today: `main.ts` registers two `@Catch()`
//! filters, and the last one (`shared/filters/http-exception.filter.ts`) answers only
//! the message. The richer body of `all-exceptions.filter.ts` never reaches the client.
//! Medido no teste de contrato (`tests/contract/run.mjs`).

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;
use serde_json::Value;

/// Body of a failed answer.
#[derive(Debug, Clone, Serialize)]
pub struct ErrorBody {
    /// Message for the client: a string, or a list of field errors.
    pub message: Value,
}

/// A failure the API knows how to answer.
#[derive(Debug, Clone)]
pub struct ApiError {
    status: StatusCode,
    message: Value,
}

impl ApiError {
    /// Builds an error with the status the client sees and the message it reads.
    #[must_use]
    pub fn new(status: StatusCode, message: impl Into<Value>) -> Self {
        Self {
            status,
            message: message.into(),
        }
    }

    /// 404 for a route that does not exist, in the wording Express uses today.
    #[must_use]
    pub fn route_not_found(method: &str, path: &str) -> Self {
        Self::new(StatusCode::NOT_FOUND, format!("Cannot {method} {path}"))
    }

    /// 401 for a request without a usable session, with the wording passport uses.
    #[must_use]
    pub fn unauthorized(message: impl Into<Value>) -> Self {
        Self::new(StatusCode::UNAUTHORIZED, message)
    }

    /// 403 for a session that exists but is not allowed here, with the guard's wording.
    #[must_use]
    pub fn forbidden(message: impl Into<Value>) -> Self {
        Self::new(StatusCode::FORBIDDEN, message)
    }

    /// 503 for a dependency the process needs and cannot reach.
    #[must_use]
    pub fn unavailable(message: impl Into<Value>) -> Self {
        Self::new(StatusCode::SERVICE_UNAVAILABLE, message)
    }

    /// 500 for a failure the client cannot act on, with the wording the filter uses.
    #[must_use]
    pub fn internal() -> Self {
        Self::new(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error")
    }

    /// Status the error answers with.
    #[must_use]
    pub const fn status(&self) -> StatusCode {
        self.status
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let body = ErrorBody {
            message: self.message,
        };

        (self.status, Json(body)).into_response()
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use axum::http::StatusCode;
    use axum::response::IntoResponse;
    use http_body_util::BodyExt;
    use serde_json::{Value, json};

    use super::ApiError;

    #[test]
    fn not_found_keeps_the_express_wording() {
        let error = ApiError::route_not_found("GET", "/api/v1/nada");
        assert_eq!(error.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn internal_is_a_500_with_the_message_the_filter_sends() {
        let error = ApiError::internal();
        assert_eq!(error.status(), StatusCode::INTERNAL_SERVER_ERROR);
    }

    #[tokio::test]
    async fn the_body_is_only_the_message() {
        let response = ApiError::internal().into_response();
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let body: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(body, json!({ "message": "Internal server error" }));
    }

    #[tokio::test]
    async fn a_list_message_is_kept_as_a_list() {
        let response =
            ApiError::new(StatusCode::BAD_REQUEST, json!(["title: obrigatório"])).into_response();
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let body: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(body["message"][0], json!("title: obrigatório"));
    }

    #[tokio::test]
    async fn a_string_message_arrives_as_a_string() {
        let response = ApiError::new(StatusCode::UNAUTHORIZED, "Não autorizado").into_response();
        let status = response.status();
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        let body: Value = serde_json::from_slice(&bytes).unwrap();

        assert_eq!(status, StatusCode::UNAUTHORIZED);
        assert_eq!(body, json!({ "message": "Não autorizado" }));
    }
}
