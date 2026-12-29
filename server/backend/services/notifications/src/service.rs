//! Notificações: a lista do destinatário, a contagem e a marcação de lidas.
//!
//! Quatro rotas, todas escopadas ao destinatário do token. O texto relativo
//! ("Há 5 min", "Ontem") nasce aqui porque é o que o Nest devolve hoje, e a forma
//! dele é contrato: sai igual, em português, com o fuso do processo em UTC.

use std::sync::Arc;

use monitorboard_domain::{Notification, NotificationRepository, NotificationStoreError};
use time::OffsetDateTime;

/// Falha no módulo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum NotificationError {
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<NotificationStoreError> for NotificationError {
    fn from(error: NotificationStoreError) -> Self {
        Self::Store(error.to_string())
    }
}

/// Uma notificação com o texto relativo que a lista devolve.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NotificationView {
    /// O aviso.
    pub notification: Notification,
    /// "Há 5 min", "Há 2h", "Ontem" ou "Há 3 dias".
    pub time: String,
}

/// O estado do módulo: as regras e a porta do banco.
#[derive(Clone)]
pub struct NotificationService {
    repo: Arc<dyn NotificationRepository>,
}

impl NotificationService {
    /// O serviço sobre um repositório.
    #[must_use]
    pub fn new(repo: Arc<dyn NotificationRepository>) -> Self {
        Self { repo }
    }

    /// As últimas 50 notificações da pessoa, com o texto relativo.
    ///
    /// # Errors
    ///
    /// Devolve [`NotificationError::Store`] quando o banco não responde.
    pub async fn list(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<Vec<NotificationView>, NotificationError> {
        let avisos = self.repo.list(user_id).await?;

        Ok(avisos
            .into_iter()
            .map(|notification| NotificationView {
                time: relative_time(now, notification.created_at),
                notification,
            })
            .collect())
    }

    /// Quantas notificações da pessoa ainda não foram lidas.
    ///
    /// # Errors
    ///
    /// Devolve [`NotificationError::Store`] quando o banco não responde.
    pub async fn unread_count(&self, user_id: &str) -> Result<i64, NotificationError> {
        Ok(self.repo.unread_count(user_id).await?)
    }

    /// Marca uma notificação como lida. Notificação de outra pessoa não muda nada.
    ///
    /// # Errors
    ///
    /// Devolve [`NotificationError::Store`] quando o banco não responde.
    pub async fn mark_read(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<u64, NotificationError> {
        Ok(self.repo.mark_read(id, user_id, now).await?)
    }

    /// Marca todas as não lidas da pessoa.
    ///
    /// # Errors
    ///
    /// Devolve [`NotificationError::Store`] quando o banco não responde.
    pub async fn mark_all_read(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<u64, NotificationError> {
        Ok(self.repo.mark_all_read(user_id, now).await?)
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

    let dias = horas / 24;
    if dias == 1 {
        return "Ontem".to_owned();
    }

    format!("Há {dias} dias")
}
