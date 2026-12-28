//! Entry the queue invokes: render the job and hand it to the transport.

use monitorboard_domain::{MailError, MailTransport};

use crate::event::MailJob;
use crate::service::{RenderedMail, render};

/// Renders the job and delivers it.
///
/// # Errors
///
/// Returns what [`render`] rejects or what the transport fails with.
pub async fn handle<T: MailTransport>(
    job: &MailJob,
    transport: &T,
) -> Result<RenderedMail, MailError> {
    let mail = render(job)?;
    transport.send(&mail.to, &mail.subject, &mail.html).await?;
    Ok(mail)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use std::sync::Mutex;

    use monitorboard_domain::{MailError, MailTransport};

    use super::handle;
    use crate::event::{MailJob, MailKind};

    #[derive(Debug, Default)]
    struct MemoryTransport {
        sent: Mutex<Vec<String>>,
    }

    impl MailTransport for MemoryTransport {
        fn send<'a>(
            &'a self,
            _to: &'a str,
            subject: &'a str,
            _body: &'a str,
        ) -> std::pin::Pin<Box<dyn std::future::Future<Output = Result<(), MailError>> + Send + 'a>>
        {
            if let Ok(mut sent) = self.sent.lock() {
                sent.push(subject.to_owned());
            }

            Box::pin(std::future::ready(Ok(())))
        }
    }

    fn job() -> MailJob {
        MailJob {
            kind: MailKind::VerifyEmail,
            to: "carlos@monitorboard.app".to_owned(),
            recipient_name: "Carlos".to_owned(),
            code: "654321".to_owned(),
        }
    }

    #[tokio::test]
    async fn handle_renders_and_hands_the_message_to_the_transport() {
        let transport = MemoryTransport::default();

        let mail = handle(&job(), &transport).await.unwrap();
        let sent = transport.sent.lock().unwrap().clone();

        assert_eq!(sent, vec!["Confirme seu e-mail".to_owned()]);
        assert_eq!(mail.subject, "Confirme seu e-mail");
    }

    #[tokio::test]
    async fn a_bad_job_is_rejected_before_the_transport() {
        let transport = MemoryTransport::default();
        let mut invalid = job();
        invalid.to = "sem-arroba".to_owned();

        assert!(handle(&invalid, &transport).await.is_err());
        assert_eq!(transport.sent.lock().unwrap().len(), 0);
    }
}
