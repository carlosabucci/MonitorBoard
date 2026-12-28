//! λ mailer: one mail job in, one rendered message out.
//!
//! Locally it reads a sample payload from `events/`; in production the same
//! `handler::handle` runs behind the queue, and the producer that publishes
//! these jobs arrives with the auth service (#20).

mod event;
mod handler;
mod service;

use std::future::Future;
use std::pin::Pin;
use std::process::ExitCode;

use monitorboard_domain::{MailError, MailTransport};

/// Transport that writes the message to the log, for local runs.
#[derive(Debug, Default, Clone, Copy)]
struct LogTransport;

impl MailTransport for LogTransport {
    fn send<'a>(
        &'a self,
        to: &'a str,
        subject: &'a str,
        body: &'a str,
    ) -> Pin<Box<dyn Future<Output = Result<(), MailError>> + Send + 'a>> {
        println!("to={to} subject={subject} bytes={}", body.len());

        Box::pin(std::future::ready(Ok(())))
    }
}

#[tokio::main]
async fn main() -> ExitCode {
    let path = std::env::args()
        .skip(1)
        .find(|argument| !argument.starts_with("--"))
        .unwrap_or_else(|| "lambdas/mailer/events/verify-email.json".to_owned());

    let raw = match std::fs::read_to_string(&path) {
        Ok(raw) => raw,
        Err(error) => {
            eprintln!("nao li {path}: {error}");
            return ExitCode::FAILURE;
        }
    };

    let job = match serde_json::from_str::<event::MailJob>(&raw) {
        Ok(job) => job,
        Err(error) => {
            eprintln!("payload invalido em {path}: {error}");
            return ExitCode::FAILURE;
        }
    };

    match handler::handle(&job, &LogTransport).await {
        Ok(mail) => {
            println!("{} -> {}", mail.subject, mail.to);
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("falha ao enviar: {error}");
            ExitCode::FAILURE
        }
    }
}
