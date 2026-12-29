//! Rotas de pessoas: listagem, perfil, preferências e as ações administrativas.
//!
//! A regra mora em [`service::PeopleService`]; aqui só entram o corpo HTTP, o status
//! e a mensagem que o `NestJS` responde no mesmo caso.

pub mod dto;
pub mod http;
pub mod service;

pub use http::{PeopleState, router};
pub use service::{PeopleError, PeopleService};
