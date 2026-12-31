#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::time::Duration;

use axum::http::StatusCode;

use super::flows::{live, ready, respond};
use monitorboard_domain::{BuildInfo, ProbeState};

fn build() -> BuildInfo {
    BuildInfo::new("0.1.0", "abc123", "2026-12-28T00:00:00.000Z")
}

#[test]
fn answers_200_while_no_database_is_wired() {
    let (status, body) = respond(ProbeState::NotConfigured, &build());

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.status, "ok");
    assert_eq!(body.db, "not_configured");
    assert_eq!(body.version, "0.1.0");
    assert_eq!(body.commit, "abc123");
}

#[test]
fn answers_503_when_the_database_is_down() {
    let (status, body) = respond(ProbeState::Down, &build());

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body.status, "degraded");
    assert_eq!(body.db, "down");
}

#[test]
fn live_is_ok_with_the_iso_timestamp() {
    let body = live();

    assert_eq!(body.status, "ok");
    assert!(
        body.timestamp.ends_with('Z'),
        "timestamp em UTC: {}",
        body.timestamp
    );
}

#[test]
fn ready_is_ok_while_the_database_answers() {
    let (status, body) = ready(Some((ProbeState::Up, Duration::from_millis(3))));

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.status, "ok");
    assert_eq!(body.detail, None);

    let checks = body.checks.expect("o check do banco roda quando há banco");
    assert_eq!(checks.database.status, "ok");
    assert_eq!(checks.database.latency_ms, 3);
}

#[test]
fn ready_is_503_when_the_database_is_down() {
    let (status, body) = ready(Some((ProbeState::Down, Duration::from_millis(2000))));

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body.status, "down");
    assert_eq!(body.detail, None);

    let checks = body.checks.expect("o check do banco roda quando há banco");
    assert_eq!(checks.database.status, "down");
    assert_eq!(checks.database.latency_ms, 2000);
}

#[test]
fn ready_is_503_with_the_reason_while_the_process_drains() {
    let (status, body) = ready(None);

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body.status, "down");
    assert_eq!(body.detail, Some("desligando"));
    assert_eq!(body.checks, None, "o desligamento não pergunta ao banco");
}

#[test]
fn ready_is_503_with_the_reason_when_no_database_is_wired() {
    let (status, body) = ready(Some((ProbeState::NotConfigured, Duration::ZERO)));

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body.status, "down");
    assert_eq!(body.detail, Some("banco não configurado"));
    assert_eq!(body.checks, None);
}
