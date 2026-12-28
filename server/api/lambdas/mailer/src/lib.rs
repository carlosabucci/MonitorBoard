//! Mail worker.
//!
//! A lambda is a queue consumer: a job comes in, the domain decides what the
//! message says, and the transport at the edge hands it over. The producer that
//! publishes these jobs arrives with auth (#20); the worker is here from the
//! first commit so the shape of a lambda is real, not a folder.

pub mod event;
pub mod render;
pub mod transport;

pub use event::{MailJob, MailKind};
pub use render::{RenderedMail, render};
pub use transport::{LogTransport, MailError, MailTransport, MemoryTransport};

/// Renders the job and hands the message to the transport.
///
/// # Errors
///
/// Returns what [`render`] rejects, or what the transport fails with.
pub async fn run<T: MailTransport>(
    job: &MailJob,
    transport: &T,
) -> Result<RenderedMail, MailError> {
    let mail = render(job)?;
    transport.send(&mail).await?;
    Ok(mail)
}
