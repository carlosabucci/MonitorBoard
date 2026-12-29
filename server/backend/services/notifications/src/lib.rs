//! Rotas de notificações: a lista, a contagem e a marcação de lidas.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{NotificationsState, router};
pub use service::{NotificationError, NotificationService, relative_time};
