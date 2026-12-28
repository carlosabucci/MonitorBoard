//! Renders a job into the message the API sends today: subject, plain text and
//! the table-based HTML layout with the accent of the `NestJS` mail service.

use monitorboard_domain::MailError;

use crate::event::{MailJob, MailKind};

/// Accent colour of the e-mail header, the same `#0071e3` the API uses.
const ACCENT: &str = "#0071e3";

/// One rendered message, ready for a transport.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RenderedMail {
    /// Destination address.
    pub to: String,
    /// Subject line.
    pub subject: String,
    /// Plain-text body, for clients that refuse HTML.
    pub text: String,
    /// HTML body.
    pub html: String,
}

/// Renders the job, or rejects it when the destination is not an address.
///
/// # Errors
///
/// Returns [`MailError::InvalidRecipient`] when the job has no usable address.
pub fn render(job: &MailJob) -> Result<RenderedMail, MailError> {
    if !job.is_valid() {
        return Err(MailError::InvalidRecipient(job.to.clone()));
    }

    let (subject, headline, instructions, expiry) = copy(job.kind);
    let name = escape(&job.recipient_name);
    let code = escape(&job.code);

    let text = format!(
        "{headline}\n\nOlá, {name}.\n\n{instructions}\n\nCódigo: {code}\n\n{expiry}\n\nSe não foi você, ignore este e-mail.\n"
    );

    let html = format!(
        "<!doctype html>\
<html lang=\"pt-BR\"><body style=\"margin:0;background:#f5f5f7;padding:32px 16px;\">\
<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\" style=\"max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;font-family:-apple-system,'Helvetica Neue',Helvetica,Arial,sans-serif;\">\
<tr><td height=\"4\" style=\"background:{ACCENT};font-size:0;line-height:0;\">&nbsp;</td></tr>\
<tr><td style=\"padding:36px 40px 24px;\">\
<p style=\"margin:0 0 18px 0;font-size:12px;font-weight:600;color:#8a8a8e;letter-spacing:.3px;\">MonitorBoard</p>\
<h1 style=\"margin:0 0 6px 0;font-size:24px;font-weight:600;color:#1d1d1f;letter-spacing:-.4px;\">{headline}</h1>\
<p style=\"margin:0;font-size:14px;color:#8a8a8e;\">Olá, {name}.</p>\
<p style=\"margin:18px 0 0 0;font-size:14px;line-height:1.6;color:#515154;\">{instructions}</p>\
</td></tr>\
<tr><td style=\"padding:0 40px;\">\
<table width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" border=\"0\"><tr><td align=\"center\" bgcolor=\"#f5f5f7\" style=\"background:#f5f5f7;border-radius:12px;padding:24px;\">\
<span style=\"font-size:30px;font-weight:600;color:#1d1d1f;letter-spacing:6px;\">{code}</span>\
<p style=\"margin:12px 0 0 0;font-size:12px;color:#8a8a8e;\">{expiry}</p>\
</td></tr></table>\
</td></tr>\
<tr><td style=\"padding:24px 40px 36px;\">\
<p style=\"margin:0;font-size:12px;color:#8a8a8e;\">Se não foi você, ignore este e-mail.</p>\
</td></tr>\
</table></body></html>"
    );

    Ok(RenderedMail {
        to: job.to.clone(),
        subject: subject.to_owned(),
        text,
        html,
    })
}

/// Subject, headline, instructions and expiry of each kind of message.
const fn copy(kind: MailKind) -> (&'static str, &'static str, &'static str, &'static str) {
    match kind {
        MailKind::VerifyEmail => (
            "Confirme seu e-mail",
            "Confirme seu e-mail",
            "Use o código abaixo para confirmar seu e-mail no MonitorBoard.",
            "O código expira em 10 minutos.",
        ),
        MailKind::ResetPassword => (
            "Redefinir sua senha",
            "Redefinir sua senha",
            "Use o código abaixo para criar uma senha nova no MonitorBoard.",
            "O código expira em 30 minutos.",
        ),
        MailKind::Invite => (
            "Você foi convidado",
            "Você foi convidado",
            "Use o código abaixo para entrar na empresa no MonitorBoard.",
            "O código expira em 7 dias.",
        ),
    }
}

/// Escapes what the API interpolates into the HTML body.
fn escape(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::render;
    use crate::event::{MailJob, MailKind};

    fn job(kind: MailKind, name: &str) -> MailJob {
        MailJob {
            kind,
            to: "carlos@monitorboard.app".to_owned(),
            recipient_name: name.to_owned(),
            code: "123456".to_owned(),
        }
    }

    #[test]
    fn verify_email_carries_the_code_and_the_subject() {
        let mail = render(&job(MailKind::VerifyEmail, "Carlos")).unwrap();

        assert_eq!(mail.subject, "Confirme seu e-mail");
        assert_eq!(mail.to, "carlos@monitorboard.app");
        assert!(mail.text.contains("123456"));
        assert!(mail.text.contains("10 minutos"));
        assert!(mail.html.contains("123456"));
        assert!(mail.html.contains("#0071e3"));
    }

    #[test]
    fn each_kind_has_its_own_copy() {
        let reset = render(&job(MailKind::ResetPassword, "Carlos")).unwrap();
        let invite = render(&job(MailKind::Invite, "Carlos")).unwrap();

        assert_eq!(reset.subject, "Redefinir sua senha");
        assert!(reset.text.contains("30 minutos"));
        assert_eq!(invite.subject, "Você foi convidado");
        assert!(invite.text.contains("7 dias"));
    }

    #[test]
    fn escapes_the_name_and_the_code() {
        let mail = render(&job(MailKind::Invite, "<script>alert(1)</script>")).unwrap();

        assert!(!mail.html.contains("<script>"));
        assert!(mail.html.contains("&lt;script&gt;"));
    }

    #[test]
    fn rejects_an_address_that_is_not_an_address() {
        let mut invalid = job(MailKind::VerifyEmail, "Carlos");
        invalid.to = "carlos".to_owned();

        assert!(render(&invalid).is_err());
    }
}
