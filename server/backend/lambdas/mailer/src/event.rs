//! The job that arrives from the queue.

use serde::{Deserialize, Serialize};

/// Which message the job asks for.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MailKind {
    /// Confirmation of the e-mail address, with the 6-digit code.
    VerifyEmail,
    /// Password reset, with the code the app already asks for.
    ResetPassword,
    /// Invitation to join the company, with the invite code.
    Invite,
}

/// One message to send.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MailJob {
    /// Which message.
    pub kind: MailKind,
    /// Destination address.
    pub to: String,
    /// Name the message greets.
    pub recipient_name: String,
    /// Code the message carries.
    pub code: String,
}

impl MailJob {
    /// Whether the destination looks like an address.
    ///
    /// The API validates the address before queueing; the worker checks again so
    /// a bad job fails as a rejected job instead of an SMTP error.
    #[must_use]
    pub fn is_valid(&self) -> bool {
        let Some((local, domain)) = self.to.split_once('@') else {
            return false;
        };

        !local.is_empty()
            && domain.contains('.')
            && !domain.starts_with('.')
            && !domain.ends_with('.')
            && !self.to.contains(char::is_whitespace)
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{MailJob, MailKind};

    fn job(to: &str) -> MailJob {
        MailJob {
            kind: MailKind::VerifyEmail,
            to: to.to_owned(),
            recipient_name: "Carlos".to_owned(),
            code: "123456".to_owned(),
        }
    }

    #[test]
    fn accepts_a_plain_address() {
        assert!(job("carlos@monitorboard.app").is_valid());
    }

    #[test]
    fn rejects_what_is_not_an_address() {
        assert!(!job("carlos").is_valid());
        assert!(!job("@monitorboard.app").is_valid());
        assert!(!job("carlos@monitorboard").is_valid());
        assert!(!job("carlos@.app").is_valid());
        assert!(!job("carlos@monitor board.app").is_valid());
        assert!(!job("").is_valid());
    }
}
