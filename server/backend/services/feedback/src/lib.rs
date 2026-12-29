//! Rotas de feedback: o relato e a lista de acesso.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{FeedbackState, router};
pub use service::{FeedbackError, FeedbackService};
