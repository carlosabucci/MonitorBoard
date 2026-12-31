//! `updates` service: the manifest the Tauri updater reads and the bundle it downloads.
//!
//! Anatomy (the one every service follows): `src/modules/<feature>/` owns the
//! dto, the flows and the tests of one route group; `service.rs` composes the use
//! cases; `http.rs` mounts the routes; `dto.rs` re-exports what the edge answers.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use service::{Bundle, UpdatesError, UpdatesService};
