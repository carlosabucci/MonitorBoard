//! Rotas de RH: notas, vagas, pulse e kudos.

pub mod documents;
pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use documents::{DocumentsError, DocumentsService, Viewer};
pub use http::{HrState, router};
pub use service::{HrError, HrService};
