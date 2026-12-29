//! Rotas de relatório: o completo e os sete blocos agregados.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{ReportState, router};
pub use service::{ReportError, ReportService};
