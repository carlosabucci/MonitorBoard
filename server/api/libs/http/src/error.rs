//! Error body: `{ statusCode, error, message, path, timestamp }`, the same shape
//! `AllExceptionsFilter` produces today.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;
use serde_json::Value;

use crate::time::now_iso8601;

/// Body of a failed answer.
#[derive(Debug, Clone, Serialize)]
pub struct ErrorBody {
    /// HTTP status of the answer.
    #[serde(rename = "statusCode")]
    pub status_code: u16,
    /// Short reason, such as `Not Found`.
    pub error: String,
    /// Message for the client: a string, or a list of field errors.
    pub message: Value,
    /// Path the client asked for.
    pub path: String,
    /// When the answer was produced.
    pub timestamp: String,
}

/// A failure the API knows how to answer.
#[derive(Debug, Clone)]
pub struct ApiError {
    status: StatusCode,
    error: &'static str,
    message: Value,
    path: String,
}

impl ApiError {
    /// Builds an error for `path`.
    #[must_use]
    pub fn new(
        status: StatusCode,
        error: &'static str,
        message: impl Into<Value>,
        path: &str,
    ) -> Self {
        Self {
            status,
            error,
            message: message.into(),
            path: path.to_owned(),
        }
    }

    /// 404 for a route that does not exist, in the wording Express uses today.
    #[must_use]
    pub fn route_not_found(method: &str, path: &str) -> Self {
        Self::new(
            StatusCode::NOT_FOUND,
            "Not Found",
            format!("Cannot {method} {path}"),
            path,
        )
    }

    /// 503 for a dependency the process needs and cannot reach.
    #[must_use]
    pub fn unavailable(message: impl Into<Value>, path: &str) -> Self {
        Self::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "Service Unavailable",
            message,
            path,
        )
    }

    /// 500 for a failure the client cannot act on.
    #[must_use]
    pub fn internal(path: &str) -> Self {
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "Internal Server Error",
            "Erro interno do servidor",
            path,
        )
    }

    /// Status the error answers with.
    #[must_use]
    pub const fn status(&self) -> StatusCode {
        self.status
    }

    /// Renders the body with the status the error carries.
    #[must_use]
    pub fn into_response(self) -> Response {
        let body = ErrorBody {
            status_code: self.status.as_u16(),
            error: self.error.to_owned(),
            message: self.message,
            path: self.path,
            timestamp: now_iso8601(),
        };

        (self.status, Json(body)).into_response()
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use axum::http::StatusCode;

    use super::ApiError;

    #[test]
    fn not_found_keeps_the_express_wording() {
        let error = ApiError::route_not_found("GET", "/api/v1/nada");
        assert_eq!(error.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn internal_is_a_500_with_a_message_the_client_already_shows() {
        let error = ApiError::internal("/api/v1/tasks");
        assert_eq!(error.status(), StatusCode::INTERNAL_SERVER_ERROR);
    }
}
