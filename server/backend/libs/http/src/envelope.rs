//! Success envelope: `{ "success": true, "timestamp": "...", "data": ... }`,
//! the same shape `TransformInterceptor` produces today.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;

use crate::time::now_iso8601;

/// Answer of a route that succeeded.
#[derive(Debug, Clone, Serialize)]
pub struct ApiResponse<T> {
    /// Always `true`: a failure is an [`crate::error::ApiError`], never this envelope.
    pub success: bool,
    /// When the answer was produced, ISO-8601 in UTC.
    pub timestamp: String,
    /// Payload of the route.
    pub data: T,
}

impl<T> ApiResponse<T> {
    /// Wraps a payload in the envelope, stamped with the current instant.
    #[must_use]
    pub fn new(data: T) -> Self {
        Self {
            success: true,
            timestamp: now_iso8601(),
            data,
        }
    }
}

/// O mesmo envelope, com `201 Created`: o status que o `@Post` do Nest responde.
#[derive(Debug, Clone)]
pub struct Created<T>(pub ApiResponse<T>);

impl<T> Created<T> {
    /// Embrulha o corpo como o `ApiResponse`, mas respondendo 201.
    #[must_use]
    pub fn new(data: T) -> Self {
        Self(ApiResponse::new(data))
    }
}

impl<T: Serialize> IntoResponse for Created<T> {
    fn into_response(self) -> Response {
        (StatusCode::CREATED, Json(self.0)).into_response()
    }
}

impl<T: Serialize> IntoResponse for ApiResponse<T> {
    fn into_response(self) -> Response {
        (StatusCode::OK, Json(self)).into_response()
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::{Value, json};

    use super::ApiResponse;

    #[test]
    fn serializes_with_success_and_timestamp() {
        let envelope = ApiResponse::new(json!({ "status": "ok" }));
        let value: Value = serde_json::to_value(&envelope).unwrap();

        assert_eq!(value["success"], json!(true));
        assert_eq!(value["data"]["status"], json!("ok"));
        assert!(
            value["timestamp"]
                .as_str()
                .is_some_and(|timestamp| timestamp.ends_with('Z'))
        );
    }
}
