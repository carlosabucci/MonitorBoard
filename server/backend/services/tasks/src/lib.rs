//! `tasks` service: the task domain, owner of its own routes.
//!
//! Anatomy (the one every service follows): `src/modules/<feature>/` owns the dto,
//! the flows, the mappers and the tests of one route group; `service.rs` composes
//! the use cases; `http.rs` mounts the routes; `dto.rs` re-exports what the edge
//! answers.

pub mod dto;
pub mod http;
pub mod identity;
pub mod modules;
pub mod service;

pub use service::TasksService;

/// Canonical path of the listing route, used in the error body.
pub(crate) const TASKS_PATH: &str = "/api/v1/tasks";

/// Canonical path of the stats route, used in the error body.
pub(crate) const STATS_PATH: &str = "/api/v1/tasks/stats";
