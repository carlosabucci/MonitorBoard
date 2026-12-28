//! Request id: reuse the one the client sent, mint one otherwise, and always
//! echo it back so a log line and a bug report can be matched.

use axum::extract::Request;
use axum::http::{HeaderName, HeaderValue};
use axum::middleware::Next;
use axum::response::Response;

/// Header the client may send and the API always answers with.
pub const HEADER: &str = "x-request-id";

/// The request id, readable from the request extensions by any handler.
#[derive(Debug, Clone)]
pub struct RequestId(pub String);

/// Middleware that resolves the request id.
pub async fn layer(mut request: Request, next: Next) -> Response {
    let incoming = request
        .headers()
        .get(HEADER)
        .and_then(|value| value.to_str().ok())
        .map(str::to_owned);

    let id = incoming.unwrap_or_else(|| uuid::Uuid::now_v7().to_string());
    request.extensions_mut().insert(RequestId(id.clone()));

    let mut response = next.run(request).await;

    match HeaderValue::from_str(&id) {
        Ok(value) => {
            response
                .headers_mut()
                .insert(HeaderName::from_static(HEADER), value);
        }
        Err(error) => {
            tracing::warn!(%error, "request id invalido, nao ecoado no cabecalho");
        }
    }

    response
}
