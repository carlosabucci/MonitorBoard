//! Auditoria: a lista paginada e o resumo da semana.

use std::sync::Arc;

use monitorboard_domain::{
    AuditQuery, AuditRecord, AuditRepository, AuditStoreError, AuditSummary,
};
use monitorboard_http::pagination::Page;
use time::{Duration, OffsetDateTime};

/// Quantas linhas a lista devolve quando ninguém pede um número, como o Nest.
pub const LIMITE_PADRAO: i64 = 50;

/// Quantos dias o resumo cobre.
pub const DIAS_DO_RESUMO: i64 = 7;

/// Falha no módulo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AuditError {
    /// `page` ou `limit` não é inteiro.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<AuditStoreError> for AuditError {
    fn from(error: AuditStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct AuditService {
    repo: Arc<dyn AuditRepository>,
}

impl AuditService {
    /// Junta o repositório de auditoria.
    #[must_use]
    pub fn new(repo: Arc<dyn AuditRepository>) -> Self {
        Self { repo }
    }

    /// As linhas do filtro, com o total.
    ///
    /// # Errors
    ///
    /// Returns [`AuditError::Store`] when the database does not answer.
    pub async fn list(
        &self,
        query: &AuditQuery,
        pagina: Page,
    ) -> Result<(Vec<AuditRecord>, i64), AuditError> {
        Ok(self.repo.list(query, pagina.limit, pagina.offset).await?)
    }

    /// O resumo dos últimos sete dias.
    ///
    /// # Errors
    ///
    /// Returns [`AuditError::Store`] when the database does not answer.
    pub async fn summary(&self, now: OffsetDateTime) -> Result<AuditSummary, AuditError> {
        Ok(self.repo.summary(resumo_desde(now)).await?)
    }
}

/// A página pedida na query, com o default do Nest (`limit` 50) e a recusa do que não é
/// inteiro, como as outras listas.
///
/// # Errors
///
/// Returns [`AuditError::Invalid`] when `page` or `limit` is not an integer.
pub fn pagina(page: Option<&str>, limit: Option<&str>) -> Result<Page, AuditError> {
    let page = inteiro(page, "page precisa ser um número inteiro")?;
    let limit = inteiro(limit, "limit precisa ser um número inteiro")?.or(Some(LIMITE_PADRAO));

    Ok(Page::new(page, limit))
}

/// Um parâmetro inteiro opcional.
fn inteiro(bruto: Option<&str>, erro: &'static str) -> Result<Option<i64>, AuditError> {
    let Some(bruto) = bruto else {
        return Ok(None);
    };

    bruto
        .trim()
        .parse::<i64>()
        .map(Some)
        .map_err(|_erro| AuditError::Invalid(erro))
}

/// O começo da janela do resumo: sete dias antes de agora.
#[must_use]
pub fn resumo_desde(now: OffsetDateTime) -> OffsetDateTime {
    now - Duration::days(DIAS_DO_RESUMO)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use time::macros::datetime;

    use super::{AuditError, pagina, resumo_desde};

    #[test]
    fn the_page_defaults_to_fifty_and_refuses_what_is_not_an_integer() {
        let padrao = pagina(None, None).unwrap();
        assert_eq!(padrao.limit, 50);
        assert_eq!(padrao.page, 1);

        let pedida = pagina(Some("3"), Some("10")).unwrap();
        assert_eq!(pedida.page, 3);
        assert_eq!(pedida.limit, 10);

        assert_eq!(
            pagina(Some("abc"), None),
            Err(AuditError::Invalid("page precisa ser um número inteiro"))
        );
        assert_eq!(
            pagina(None, Some("abc")),
            Err(AuditError::Invalid("limit precisa ser um número inteiro"))
        );
    }

    #[test]
    fn the_summary_window_is_seven_days() {
        assert_eq!(
            resumo_desde(datetime!(2026-12-30 12:00 UTC)),
            datetime!(2026-12-23 12:00 UTC)
        );
    }
}
