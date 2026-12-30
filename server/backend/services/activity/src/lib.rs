//! Rota de atividade: o feed recente, com o autor de cada linha.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{ActivityState, router};
pub use service::{ActivityError, ActivityService, relative_time};
