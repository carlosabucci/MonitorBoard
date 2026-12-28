//! The `system` service: what describes the process itself, not the business.
//!
//! Anatomy (the one every service follows):
//!
//! - `domain/` — pure rules and ports; knows nothing about axum or a database.
//! - `modules/<feature>/` — one folder per route group, with `dto/`, `flow` and `tests`.
//! - `routes` — mounts the module handlers on the router; no business rule.

pub mod domain;
pub mod modules;

mod routes;

pub use routes::{AppState, router};
