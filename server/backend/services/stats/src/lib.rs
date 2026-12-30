//! Rota das estatísticas: o painel agregado da home.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{StatsState, router};
pub use service::{StatsError, StatsService};
