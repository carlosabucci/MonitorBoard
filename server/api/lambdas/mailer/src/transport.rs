//! Where a rendered message goes.

use std::future::Future;

use crate::render::RenderedMail;

/// Failure while queueing or sending a message.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum MailError {
    /// The destination is not an address.
    #[error("destinatario invalido: {0}")]
    InvalidRecipient(String),
    /// The transport could not hand the message over.
    #[error("transporte falhou: {0}")]
    Transport(String),
}

/// Port: the edge that delivers a message. SMTP and Resend are adapters here.
pub trait MailTransport: Send + Sync {
    /// Sends one rendered message.
    ///
    /// # Errors
    ///
    /// Returns [`MailError::Transport`] when the edge cannot hand the message over.
    fn send(&self, mail: &RenderedMail) -> impl Future<Output = Result<(), MailError>> + Send;
}

/// Transport that writes the message to the log, for local development.
#[derive(Debug, Default, Clone, Copy)]
pub struct LogTransport;

impl MailTransport for LogTransport {
    fn send(&self, mail: &RenderedMail) -> impl Future<Output = Result<(), MailError>> + Send {
        tracing::info!(to = %mail.to, subject = %mail.subject, "mail entregue ao log");
        std::future::ready(Ok(()))
    }
}

/// Transport that keeps the messages in memory, for tests.
#[derive(Debug, Default)]
pub struct MemoryTransport {
    sent: std::sync::Mutex<Vec<RenderedMail>>,
}

impl MemoryTransport {
    /// Messages handed to the transport, in order.
    #[must_use]
    pub fn sent(&self) -> Vec<RenderedMail> {
        match self.sent.lock() {
            Ok(sent) => sent.clone(),
            Err(_poisoned) => Vec::new(),
        }
    }
}

impl MailTransport for MemoryTransport {
    fn send(&self, mail: &RenderedMail) -> impl Future<Output = Result<(), MailError>> + Send {
        let result = match self.sent.lock() {
            Ok(mut sent) => {
                sent.push(mail.clone());
                Ok(())
            }
            Err(error) => Err(MailError::Transport(error.to_string())),
        };

        std::future::ready(result)
    }
}
