//! Transporte de e-mail atrás da porta [`MailTransport`] do domínio.
//!
//! Hoje existe um adapter só: o `OutboxMailer`, que grava cada mensagem como arquivo
//! e **não entrega nada**. É o que permite o fluxo de registro funcionar e ser testado
//! sem credencial de provedor e sem mandar e-mail para ninguém de verdade. O adapter
//! SMTP entra quando houver credencial: a porta já está no domínio e os serviços
//! dependem dela, não deste crate.

pub mod outbox;
pub mod templates;

pub use outbox::OutboxMailer;
pub use templates::{password_changed, password_reset, verification_code, welcome};
