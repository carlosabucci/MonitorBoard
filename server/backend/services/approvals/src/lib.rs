//! Rotas da fila de aprovação: a lista dos pedidos e a decisão.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{ApprovalsState, router};
pub use service::{ApprovalError, ApprovalService};
