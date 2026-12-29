//! Rotas de convite: gerar, listar, consultar, revogar e limpar.
//!
//! A regra mora em [`service::InvitesService`]; aqui só entram o corpo HTTP, o status
//! e a mensagem que o `NestJS` responde no mesmo caso.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::router;
pub use service::{InviteError, InvitesService};
