//! Convites de registro: o estado do código e o que o módulo precisa do banco.
//!
//! Um convite é a porta de entrada do produto: código no formato `ABCD-1234`, um
//! único uso, prazo e revogação. O estado é derivado dos três carimbos
//! (`usedAt`, `revokedAt`, `expiresAt`), na mesma ordem que o `InviteService` do
//! Nest resolve: usado ganha de revogado, revogado ganha de expirado.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Quem criou ou usou o convite, como a lista mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InviteUser {
    /// Id da conta.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
}

/// Estado do convite, como o Nest calcula.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InviteStatus {
    /// Ainda serve para cadastro.
    Active,
    /// Já foi usado por alguém.
    Used,
    /// Foi revogado antes de usar.
    Revoked,
    /// Venceu sem uso.
    Expired,
}

impl InviteStatus {
    /// O texto que a lista devolve no campo `status`.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Active => "active",
            Self::Used => "used",
            Self::Revoked => "revoked",
            Self::Expired => "expired",
        }
    }
}

/// Uma linha de convite.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InviteRecord {
    /// Código, no formato `ABCD-1234`.
    pub code: String,
    /// Quando vence.
    pub expires_at: OffsetDateTime,
    /// Quando foi usado.
    pub used_at: Option<OffsetDateTime>,
    /// Quando foi revogado.
    pub revoked_at: Option<OffsetDateTime>,
    /// Anotação livre de quem criou.
    pub note: Option<String>,
    /// Quando foi criado.
    pub created_at: Option<OffsetDateTime>,
    /// Quem criou.
    pub created_by: Option<InviteUser>,
    /// Quem usou, quando usado.
    pub used_by: Option<InviteUser>,
}

impl InviteRecord {
    /// O estado, na ordem do Nest: usado, revogado, expirado, ativo.
    #[must_use]
    pub fn status(&self, now: OffsetDateTime) -> InviteStatus {
        if self.used_at.is_some() {
            return InviteStatus::Used;
        }
        if self.revoked_at.is_some() {
            return InviteStatus::Revoked;
        }
        if self.expires_at < now {
            return InviteStatus::Expired;
        }

        InviteStatus::Active
    }
}

/// Os números do topo da tela de convites.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct InviteStats {
    /// Todos os códigos.
    pub total: i64,
    /// Os que ainda servem.
    pub active: i64,
    /// Os que já foram usados.
    pub used: i64,
    /// Os revogados.
    pub revoked: i64,
    /// Os que venceram sem uso.
    pub expired: i64,
}

/// Falha ao ler ou gravar convites.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum InviteStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// O código já existe: a constraint de unicidade recusou o insert.
    #[error("codigo de convite duplicado")]
    Duplicate,
}

/// Port: o estado dos convites. O adapter vive na borda.
pub trait InviteRepository: Send + Sync {
    /// Todos os convites, do mais novo para o mais antigo.
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<InviteRecord>, InviteStoreError>> + Send + '_>>;

    /// Um convite pelo código, ou `None`.
    fn find(
        &self,
        code: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<InviteRecord>, InviteStoreError>> + Send + '_>>;

    /// Grava o convite; a unicidade é da constraint, não de uma checagem antes.
    fn create(
        &self,
        code: &str,
        expires_at: OffsetDateTime,
        note: Option<&str>,
        created_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), InviteStoreError>> + Send + '_>>;

    /// Revoga, se ainda der: `false` quando o código sumiu ou já não era revogável.
    fn revoke(
        &self,
        code: &str,
        revoked_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, InviteStoreError>> + Send + '_>>;

    /// Revoga todos os ativos, devolvendo quantos foram.
    fn revoke_all(
        &self,
        revoked_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, InviteStoreError>> + Send + '_>>;

    /// Apaga os expirados que nunca foram usados nem revogados.
    fn cleanup(
        &self,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, InviteStoreError>> + Send + '_>>;

    /// Os números da tela, numa consulta só.
    fn stats(
        &self,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<InviteStats, InviteStoreError>> + Send + '_>>;
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use time::macros::datetime;

    use super::{InviteRecord, InviteStatus};

    fn convite(
        used_at: Option<time::OffsetDateTime>,
        revoked_at: Option<time::OffsetDateTime>,
        expires_at: time::OffsetDateTime,
    ) -> InviteRecord {
        InviteRecord {
            code: "ABCD-1234".to_owned(),
            expires_at,
            used_at,
            revoked_at,
            note: None,
            created_at: None,
            created_by: None,
            used_by: None,
        }
    }

    #[test]
    fn used_wins_over_revoked_and_expired() {
        let agora = datetime!(2026-12-28 12:00 UTC);
        let registro = convite(
            Some(datetime!(2026-12-27 12:00 UTC)),
            Some(datetime!(2026-12-27 13:00 UTC)),
            datetime!(2026-12-26 12:00 UTC),
        );

        assert_eq!(registro.status(agora), InviteStatus::Used);
    }

    #[test]
    fn revoked_wins_over_expired() {
        let agora = datetime!(2026-12-28 12:00 UTC);
        let registro = convite(
            None,
            Some(datetime!(2026-12-27 13:00 UTC)),
            datetime!(2026-12-26 12:00 UTC),
        );

        assert_eq!(registro.status(agora), InviteStatus::Revoked);
    }

    #[test]
    fn an_expired_code_is_expired_and_a_fresh_one_is_active() {
        let agora = datetime!(2026-12-28 12:00 UTC);

        assert_eq!(
            convite(None, None, datetime!(2026-12-27 12:00 UTC)).status(agora),
            InviteStatus::Expired
        );
        assert_eq!(
            convite(None, None, datetime!(2026-12-30 12:00 UTC)).status(agora),
            InviteStatus::Active
        );
    }

    #[test]
    fn the_status_text_is_the_one_the_app_reads() {
        assert_eq!(InviteStatus::Active.as_str(), "active");
        assert_eq!(InviteStatus::Used.as_str(), "used");
        assert_eq!(InviteStatus::Revoked.as_str(), "revoked");
        assert_eq!(InviteStatus::Expired.as_str(), "expired");
    }
}
