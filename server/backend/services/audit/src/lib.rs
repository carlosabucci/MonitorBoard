//! Rotas de auditoria: a trilha paginada e o resumo dos últimos sete dias.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{AuditState, router};
pub use service::{AuditError, AuditService};
