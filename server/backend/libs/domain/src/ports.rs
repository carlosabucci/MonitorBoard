//! Ports the edge implements: what the domain needs from the outside world.

use std::future::Future;

/// Failure while delivering a message.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum MailError {
    /// The destination is not an address.
    #[error("destinatario invalido: {0}")]
    InvalidRecipient(String),
    /// The transport could not hand the message over.
    #[error("transporte falhou: {0}")]
    Transport(String),
}

/// Port: the edge that delivers a rendered message. SMTP and Resend are adapters.
pub trait MailTransport: Send + Sync {
    /// Sends one message already rendered by the worker.
    ///
    /// # Errors
    ///
    /// Returns [`MailError::Transport`] when the edge cannot hand the message over.
    fn send(
        &self,
        to: &str,
        subject: &str,
        body: &str,
    ) -> impl Future<Output = Result<(), MailError>> + Send;
}
