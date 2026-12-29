//! Rotas de OKR: lista, detalhe, criação, edição e remoção.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{OkrState, router};
pub use service::{OkrError, OkrService};
