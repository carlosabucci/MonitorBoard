#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use monitorboard_domain::{BuildInfo, NoDatabase};
use monitorboard_system::{Draining, ProcessInfo, SystemService, http::router};
use serde_json::Value;
use tower::ServiceExt;

fn app() -> axum::Router {
    router(service(Draining::new()))
}

fn service(draining: Draining) -> SystemService {
    SystemService::new(
        Arc::new(NoDatabase),
        BuildInfo::new("0.1.0", "abc123", "2026-12-28T00:00:00.000Z"),
        ProcessInfo::new("Inserth API", "production"),
        draining,
    )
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

#[tokio::test]
async fn live_answers_in_the_nest_envelope() {
    let (status, body) = get("/health/live").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["success"], Value::Bool(true));
    assert_eq!(body["data"]["status"], Value::from("ok"));
    assert!(
        body["data"]["timestamp"]
            .as_str()
            .is_some_and(|timestamp| timestamp.ends_with('Z'))
    );
}

#[tokio::test]
async fn ready_answers_503_with_the_reason_when_no_database_is_wired() {
    let (status, body) = get("/health/ready").await;

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["data"]["status"], Value::from("down"));
    assert_eq!(body["data"]["detail"], Value::from("banco não configurado"));
}

#[tokio::test]
async fn ready_answers_503_while_the_process_drains() {
    let draining = Draining::new();
    draining.begin();

    let response = router(service(draining))
        .oneshot(
            Request::builder()
                .uri("/health/ready")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&bytes).unwrap();

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["data"]["detail"], Value::from("desligando"));
}

#[tokio::test]
async fn the_root_route_answers_under_the_versioned_prefix() {
    let app = axum::Router::new().nest("/api/v1", router(service(Draining::new())));

    let response = app
        .oneshot(
            Request::builder()
                .uri("/api/v1")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&bytes).unwrap();

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["data"]["status"], Value::from("ok"));
    assert_eq!(body["data"]["app"], Value::from("Inserth API"));
    assert_eq!(body["data"]["version"], Value::from("0.1.0"));
    assert_eq!(body["data"]["environment"], Value::from("production"));
    assert!(
        body["data"]["timestamp"]
            .as_str()
            .is_some_and(|timestamp| timestamp.ends_with('Z'))
    );
}
