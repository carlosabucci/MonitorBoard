//! Atividade: as últimas linhas do feed, com o texto relativo do Nest.

use std::sync::Arc;

use monitorboard_domain::{Activity, ActivityRepository, ActivityStoreError};
use time::OffsetDateTime;

/// Quantas linhas a rota devolve quando ninguém pede um número.
pub const LIMITE_PADRAO: i64 = 20;

/// Falha no módulo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ActivityError {
    /// `limit` não é um inteiro válido.
    #[error("limit precisa ser um número inteiro")]
    InvalidLimit,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<ActivityStoreError> for ActivityError {
    fn from(error: ActivityStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

/// Uma linha do feed com o texto relativo que a tela mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ActivityView {
    /// A linha.
    pub activity: Activity,
    /// "Há 5 min", "Há 2h" ou "Há 3 dias".
    pub time: String,
}

/// As regras do módulo.
#[derive(Clone)]
pub struct ActivityService {
    repo: Arc<dyn ActivityRepository>,
}

impl ActivityService {
    /// Junta o repositório de atividade.
    #[must_use]
    pub fn new(repo: Arc<dyn ActivityRepository>) -> Self {
        Self { repo }
    }

    /// As últimas linhas, da mais recente para a mais antiga.
    ///
    /// # Errors
    ///
    /// Returns [`ActivityError::Store`] when the database does not answer.
    pub async fn list(
        &self,
        limit: i64,
        now: OffsetDateTime,
    ) -> Result<Vec<ActivityView>, ActivityError> {
        let linhas = self.repo.list(limit).await?;

        Ok(linhas
            .into_iter()
            .map(|activity| ActivityView {
                time: relative_time(now, activity.created_at),
                activity,
            })
            .collect())
    }
}

/// Lê o `limit` da query, com o default do Nest e a recusa do que não é inteiro.
///
/// # Errors
///
/// Returns [`ActivityError::InvalidLimit`] when the value is not a non-negative integer.
pub fn limite(bruto: Option<&str>) -> Result<i64, ActivityError> {
    let Some(bruto) = bruto else {
        return Ok(LIMITE_PADRAO);
    };

    match bruto.trim().parse::<i64>() {
        Ok(valor) if valor >= 0 => Ok(valor),
        _ => Err(ActivityError::InvalidLimit),
    }
}

/// O texto relativo do `formatTime` do Nest, com os mesmos cortes.
#[must_use]
pub fn relative_time(now: OffsetDateTime, created_at: OffsetDateTime) -> String {
    let minutos = (now - created_at).whole_minutes();

    if minutos < 60 {
        return format!("Há {minutos} min");
    }

    let horas = minutos / 60;
    if horas < 24 {
        return format!("Há {horas}h");
    }

    format!("Há {} dias", horas / 24)
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use time::macros::datetime;

    use super::{ActivityError, limite, relative_time};

    #[test]
    fn the_limit_defaults_and_refuses_what_is_not_an_integer() {
        assert_eq!(limite(None), Ok(20));
        assert_eq!(limite(Some("5")), Ok(5));
        assert_eq!(limite(Some("0")), Ok(0));
        assert_eq!(limite(Some("abc")), Err(ActivityError::InvalidLimit));
        assert_eq!(limite(Some("-1")), Err(ActivityError::InvalidLimit));
        assert_eq!(limite(Some("1.5")), Err(ActivityError::InvalidLimit));
    }

    #[test]
    fn the_relative_time_follows_the_nest_cuts() {
        let agora = datetime!(2026-12-30 12:00 UTC);

        assert_eq!(
            relative_time(agora, datetime!(2026-12-30 11:55 UTC)),
            "Há 5 min"
        );
        assert_eq!(
            relative_time(agora, datetime!(2026-12-30 09:00 UTC)),
            "Há 3h"
        );
        assert_eq!(
            relative_time(agora, datetime!(2026-12-27 12:00 UTC)),
            "Há 3 dias"
        );
    }
}
