//! Domain types and ports shared by the API and the workers.
//!
//! Nothing here does I/O and nothing here knows axum, sqlx or SMTP: the domain
//! states the rules and the ports, the edge provides the adapters.

pub mod build;
pub mod health;
pub mod ports;

pub use build::BuildInfo;
pub use health::{DatabaseProbe, Health, HealthStatus, NoDatabase, ProbeState};
pub use ports::{MailError, MailTransport};
