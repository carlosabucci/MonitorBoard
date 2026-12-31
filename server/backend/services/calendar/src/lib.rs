//! Rotas de calendário: lista por usuário, criação com participantes, edição e remoção.

pub mod dto;
pub mod http;
pub mod ical;
pub mod modules;
pub mod service;

pub use http::{CalendarState, router};
pub use service::{CalendarError, CalendarService};
