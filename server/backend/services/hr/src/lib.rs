//! Rotas de RH: notas, vagas, pulse e kudos.

pub mod absence;
pub mod documents;
pub mod dto;
pub mod http;
pub mod modules;
pub mod public_link;
pub mod pulse;
pub mod service;

pub use absence::{AbsenceError, AbsencesService};
pub use documents::{DocumentsError, DocumentsService, Viewer};
pub use http::{HrState, router};
pub use public_link::{Limitador, PublicLinkError, PublicLinkService};
pub use pulse::{PulseCyclesService, PulseError};
pub use service::{HrError, HrService};
