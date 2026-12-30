//! As regras das estatísticas: nenhuma além de saber de quem é o painel.

use std::sync::Arc;

use monitorboard_domain::{Dashboard, StatsRepository, StatsStoreError};

/// Falha do módulo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum StatsError {
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<StatsStoreError> for StatsError {
    fn from(erro: StatsStoreError) -> Self {
        match erro {
            StatsStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras das estatísticas.
#[derive(Clone)]
pub struct StatsService {
    stats: Arc<dyn StatsRepository>,
}

impl StatsService {
    /// Junta o repositório das estatísticas.
    #[must_use]
    pub fn new(stats: Arc<dyn StatsRepository>) -> Self {
        Self { stats }
    }

    /// O painel de quem chamou.
    ///
    /// # Errors
    ///
    /// Returns [`StatsError::Store`] quando o banco não responde.
    pub async fn dashboard(&self, user_id: &str) -> Result<Dashboard, StatsError> {
        Ok(self.stats.dashboard(user_id).await?)
    }
}
