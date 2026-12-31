#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use monitorboard_domain::BuildInfo;

use super::flows::respond;
use crate::service::ProcessInfo;

fn build() -> BuildInfo {
    BuildInfo::new("0.1.0", "abc123", "2026-12-28T00:00:00.000Z")
}

#[test]
fn answers_the_fields_the_nest_answers() {
    let body = respond(&build(), &ProcessInfo::new("Inserth API", "production"));

    assert_eq!(body.status, "ok");
    assert_eq!(body.app, "Inserth API");
    assert_eq!(body.version, "0.1.0");
    assert_eq!(body.environment, "production");
    assert!(
        body.timestamp.ends_with('Z'),
        "timestamp em UTC: {}",
        body.timestamp
    );
}

#[test]
fn the_app_name_and_the_environment_come_from_the_process() {
    let body = respond(
        &build(),
        &ProcessInfo::new("MonitorBoard API", "development"),
    );

    assert_eq!(body.app, "MonitorBoard API");
    assert_eq!(body.environment, "development");
}
