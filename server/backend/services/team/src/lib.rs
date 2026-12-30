//! Rotas do time: os membros com presença e cargo, e os comentários da pessoa.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{TeamState, router};
pub use service::{TeamError, TeamService};
