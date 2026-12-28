#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use monitorboard_domain::{BuildInfo, NoDatabase};
use monitorboard_system::{SystemService, http::router};
use serde_json::Value;
use tower::ServiceExt;

fn app() -> axum::Router {
    router(SystemService::new(
        Arc::new(NoDatabase),
        BuildInfo::new("0.1.0", "abc123", "2026-12-28T00:00:00.000Z"),
    ))
}

async fn get(path: &str) -> (StatusCode, Value) {
    let response = app()
        .oneshot(Request::builder().uri(path).body(Body::empty()).unwrap())
        .await
        .unwrap();

    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap())
}

#[tokio::test]
async fn health_answers_in_the_nest_envelope() {
    let (status, body) = get("/health").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["success"], Value::Bool(true));
    assert_eq!(body["data"]["status"], Value::from("ok"));
    assert_eq!(body["data"]["db"], Value::from("not_configured"));
    assert!(
        body["timestamp"]
            .as_str()
            .is_some_and(|timestamp| timestamp.ends_with('Z'))
    );
}

#[tokio::test]
async fn version_answers_camel_case_fields() {
    let (status, body) = get("/version").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["version"], Value::from("0.1.0"));
    assert_eq!(body["data"]["commit"], Value::from("abc123"));
    assert_eq!(
        body["data"]["builtAt"],
        Value::from("2026-12-28T00:00:00.000Z")
    );
}
