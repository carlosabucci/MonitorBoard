//! Rotas do anexo privado: a URL de upload, o `complete`, a leitura e o apagar.

pub mod dto;
pub mod http;
pub mod modules;
pub mod service;

pub use http::{AttachmentsState, router};
pub use service::{AttachmentsError, AttachmentsService, BaldeProbe, ObjectProbe};
