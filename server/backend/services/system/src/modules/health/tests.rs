#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use axum::http::StatusCode;

use super::flows::respond;
use monitorboard_domain::{BuildInfo, DatabaseProbe, NoDatabase, ProbeState};

struct Down;

impl DatabaseProbe for Down {
    fn check(&self) -> ProbeState {
        ProbeState::Down
    }
}

fn build() -> BuildInfo {
    BuildInfo::new("0.1.0", "abc123", "2026-12-28T00:00:00.000Z")
}

#[test]
fn answers_200_while_no_database_is_wired() {
    let (status, body) = respond(&NoDatabase, &build());

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body.status, "ok");
    assert_eq!(body.db, "not_configured");
    assert_eq!(body.version, "0.1.0");
    assert_eq!(body.commit, "abc123");
}

#[test]
fn answers_503_when_the_database_is_down() {
    let (status, body) = respond(&Down, &build());

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body.status, "degraded");
    assert_eq!(body.db, "down");
}
