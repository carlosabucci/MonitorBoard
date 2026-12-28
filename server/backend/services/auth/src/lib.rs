//! Rotas de sessão: login, refresh e logout.
//!
//! A regra mora em `monitorboard-auth`; aqui só entram o corpo HTTP, o status e a
//! mensagem que o `NestJS` responde no mesmo caso.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{AuthState, router};
pub use service::AuthService;
