//! Ports the edge implements: what the domain needs from the outside world.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

use crate::actor::TaskScope;
use crate::task::{Task, TaskActivity, TaskChartDay, TaskPage, TaskQuery, TaskStats};
use crate::task_input::{TaskDraft, TaskUpdate};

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
    fn send<'a>(
        &'a self,
        to: &'a str,
        subject: &'a str,
        body: &'a str,
    ) -> Pin<Box<dyn Future<Output = Result<(), MailError>> + Send + 'a>>;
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

    /// Daily counts of the tasks the scope sees, one entry per day, oldest first.
    fn chart(
        &self,
        scope: TaskScope,
        days: i32,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<TaskChartDay>, TaskStoreError>> + Send + '_>>;

    /// One task by id, removed or not: the write routes need it to authorize.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>>;

    /// Inserts the task with `id` and returns it as the listing would read it.
    fn create(
        &self,
        id: String,
        draft: TaskDraft,
        creator_id: String,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Task, TaskStoreError>> + Send + '_>>;

    /// Applies the resolved update; `None` when the row is gone.
    fn update(
        &self,
        id: String,
        update: TaskUpdate,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>>;

    /// Marks the task as removed; `false` when the row is gone.
    fn soft_delete(
        &self,
        id: String,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, TaskStoreError>> + Send + '_>>;

    /// Writes the activity record of the creation.
    fn log_activity(
        &self,
        activity: TaskActivity,
    ) -> Pin<Box<dyn Future<Output = Result<(), TaskStoreError>> + Send + '_>>;
}
