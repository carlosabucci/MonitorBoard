//! Ports the edge implements: what the domain needs from the outside world.

use std::future::Future;
use std::pin::Pin;

use crate::actor::TaskScope;
use crate::task::{TaskPage, TaskQuery, TaskStats};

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

/// Failure while reading tasks.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TaskStoreError {
    /// The database did not answer or refused the query.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// A column came back with a value the domain does not know: the schema drifted.
    #[error("valor inesperado em {column}: {value}")]
    Corrupt {
        /// Column that came back with the unknown value.
        column: &'static str,
        /// Value that was read.
        value: String,
    },
}

/// Port: reading tasks. The adapter lives at the edge; this is what it must answer.
pub trait TaskRepository: Send + Sync {
    /// One page of the listing, plus the total that matches the filter.
    fn list(
        &self,
        query: TaskQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TaskPage, TaskStoreError>> + Send + '_>>;

    /// Numbers of the task screen, for the same scope as the listing.
    fn stats(
        &self,
        scope: TaskScope,
    ) -> Pin<Box<dyn Future<Output = Result<TaskStats, TaskStoreError>> + Send + '_>>;
}
