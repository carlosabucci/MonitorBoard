//! Rotas de cargo: a lista, as permissões de um cargo e a checagem de uma permissão.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{RolesState, router, router_publico};
pub use service::{check, permissions_of};
