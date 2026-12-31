//! Rotas de RH: notas, vagas, pulse e kudos.

pub mod documents;
pub mod dto;
pub mod http;
pub mod modules;
pub mod pulse;
pub mod service;

pub use documents::{DocumentsError, DocumentsService, Viewer};
pub use http::{HrState, router};
pub use pulse::{PulseCyclesService, PulseError};
pub use service::{HrError, HrService};
