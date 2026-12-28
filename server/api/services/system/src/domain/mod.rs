//! Domain of the system service: pure rules, no axum and no I/O.

mod build;
mod health;

pub use build::BuildInfo;
pub use health::{DatabaseProbe, Health, HealthStatus, NoDatabase, ProbeState};
