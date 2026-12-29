//! Rotas de finanças: agregados da tela, lista paginada e escrita dos lançamentos.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{FinanceState, router};
pub use service::{FinanceError, FinanceService};
