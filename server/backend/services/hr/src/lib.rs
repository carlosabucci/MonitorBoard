//! Rotas de RH: notas, vagas, pulse e kudos.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{HrState, router};
pub use service::{HrError, HrService};
