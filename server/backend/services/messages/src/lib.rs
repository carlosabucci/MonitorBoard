//! Rotas de mensagem: caixa de entrada, enviadas, envio, broadcast e o estado da linha.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{MessagesState, router};
pub use service::{MessageError, MessageService, relative_time};
