//! Rotas de projeto: lista com cartões, detalhe, criação, edição e remoção.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{ProjectState, router};
pub use service::{ProjectError, ProjectService};
