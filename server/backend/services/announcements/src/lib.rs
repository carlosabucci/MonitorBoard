//! Rotas de comunicados: lista, detalhe, publicação, edição e remoção.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{AnnouncementsState, router};
pub use service::{AnnouncementError, AnnouncementService};
