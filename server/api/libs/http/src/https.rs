//! HTTPS everywhere: a plain request behind a declared TLS proxy is redirected,
//! never served.

use axum::extract::{Request, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

/// Header the trusted proxy uses to declare the original scheme.
pub const FORWARDED_PROTO: &str = "x-forwarded-proto";

/// Header the trusted proxy uses to declare the original host.
pub const FORWARDED_HOST: &str = "x-forwarded-host";

/// Redirects a plain request to https with `308` when TLS terminates in the proxy.
///
/// With `enabled` false (development on loopback) the request passes through.
pub async fn enforce(State(enabled): State<bool>, request: Request, next: Next) -> Response {
    if !enabled || is_secure(&request) {
        return next.run(request).await;
    }

    let Some(host) = host_of(&request) else {
        tracing::warn!("redirect de https sem host: request recusado");
        return StatusCode::BAD_REQUEST.into_response();
    };

    let path = request
        .uri()
        .path_and_query()
        .map_or("/", axum::http::uri::PathAndQuery::as_str);
    let location = format!("https://{host}{path}");

    match HeaderValue::from_str(&location) {
        Ok(value) => {
            let mut response = StatusCode::PERMANENT_REDIRECT.into_response();
            response.headers_mut().insert(header::LOCATION, value);
            response
        }
        Err(error) => {
            tracing::warn!(%error, "location invalido no redirect de https");
            StatusCode::BAD_REQUEST.into_response()
        }
    }
}

/// Whether the trusted proxy declared the request as https.
fn is_secure(request: &Request) -> bool {
    request
        .headers()
        .get(FORWARDED_PROTO)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|proto| proto.trim().eq_ignore_ascii_case("https"))
}

/// Host the client asked for, from the proxy header or the request itself.
fn host_of(request: &Request) -> Option<String> {
    let forwarded = request
        .headers()
        .get(FORWARDED_HOST)
        .and_then(|value| value.to_str().ok());
    let host = forwarded.or_else(|| {
        request
            .headers()
            .get(header::HOST)
            .and_then(|value| value.to_str().ok())
    })?;

    let host = host.split(',').next()?.trim();

    if host.is_empty() {
        None
    } else {
        Some(host.to_owned())
    }
}
