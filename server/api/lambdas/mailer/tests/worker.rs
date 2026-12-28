#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use lambda_mailer::{MailJob, MailKind, MemoryTransport, run};

fn job() -> MailJob {
    MailJob {
        kind: MailKind::VerifyEmail,
        to: "carlos@monitorboard.app".to_owned(),
        recipient_name: "Carlos".to_owned(),
        code: "654321".to_owned(),
    }
}

#[tokio::test]
async fn run_renders_and_hands_the_message_to_the_transport() {
    let transport = MemoryTransport::default();

    let mail = run(&job(), &transport).await.unwrap();
    let sent = transport.sent();

    assert_eq!(sent.len(), 1);
    assert_eq!(sent[0], mail);
    assert_eq!(sent[0].subject, "Confirme seu e-mail");
}

#[tokio::test]
async fn a_bad_job_is_rejected_before_the_transport() {
    let transport = MemoryTransport::default();
    let mut invalid = job();
    invalid.to = "sem-arroba".to_owned();

    assert!(run(&invalid, &transport).await.is_err());
    assert_eq!(transport.sent(), Vec::new());
}
