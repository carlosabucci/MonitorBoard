//! Mensagens: a caixa de entrada, as enviadas e o estado de cada linha.
//!
//! As regras são as do `messages.service.ts`: quem recebe (ou todo mundo, no broadcast)
//! e quem enviou veem a mensagem, o resto leva 403; apagar do remetente marca
//! `senderDeleted`, do destinatário marca `deletedAt`. O texto relativo nasce aqui.

use std::sync::Arc;

use monitorboard_domain::{MessageRepository, MessageStoreError, MessageView, NewMessage};
use serde_json::{Map, Value};
use time::OffsetDateTime;

/// Quantas mensagens a caixa devolve por página quando o cliente não pede nada.
pub const LIMITE_DA_CAIXA: i64 = 100;

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum MessageError {
    /// Mensagem que não existe.
    #[error("Mensagem não encontrada")]
    NotFound,
    /// Quem chamou não é remetente nem destinatário.
    #[error("Acesso negado")]
    Forbidden,
    /// Destinatário que não existe.
    #[error("Destinatário não encontrado")]
    RecipientNotFound,
    /// Corpo fora do que o envio precisa.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<MessageStoreError> for MessageError {
    fn from(error: MessageStoreError) -> Self {
        match error {
            MessageStoreError::NotFound => Self::NotFound,
            MessageStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// Uma linha da caixa de entrada com o texto relativo.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InboxView {
    /// A linha.
    pub view: MessageView,
    /// "Agora", "Há 5 min", "Há 2h", "Ontem" ou "Há 3 dias".
    pub time: String,
}

/// As regras do módulo.
#[derive(Clone)]
pub struct MessageService {
    repo: Arc<dyn MessageRepository>,
}

impl MessageService {
    /// Junta o repositório de mensagens.
    #[must_use]
    pub fn new(repo: Arc<dyn MessageRepository>) -> Self {
        Self { repo }
    }

    /// A caixa de entrada de quem chamou.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::Store`] when the database does not answer.
    pub async fn inbox(
        &self,
        user_id: &str,
        now: OffsetDateTime,
        page: i64,
        limit: i64,
    ) -> Result<Vec<InboxView>, MessageError> {
        // O teto é da caixa, como o `getPaginationOptions` do Nest: pedir 500 devolve 100,
        // não erro, porque a tela atual pede o padrão e quem pedir mais só recebe o teto.
        let limit = limit.clamp(1, LIMITE_DA_CAIXA);
        let offset = (page.max(1) - 1) * limit;

        let linhas = self.repo.inbox(user_id, limit, offset).await?;

        Ok(linhas
            .into_iter()
            .map(|view| InboxView {
                time: relative_time(now, view.message.created_at),
                view,
            })
            .collect())
    }

    /// As enviadas de quem chamou.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::Store`] when the database does not answer.
    pub async fn sent(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<Vec<InboxView>, MessageError> {
        let linhas = self.repo.sent(user_id).await?;

        Ok(linhas
            .into_iter()
            .map(|view| InboxView {
                time: relative_time(now, view.message.created_at),
                view,
            })
            .collect())
    }

    /// Quantas da caixa de entrada ainda não foram lidas.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::Store`] when the database does not answer.
    pub async fn unread_count(&self, user_id: &str) -> Result<i64, MessageError> {
        Ok(self.repo.unread_count(user_id).await?)
    }

    /// Uma mensagem, com o recorte de quem pode vê-la.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::NotFound`] for a gone message and
    /// [`MessageError::Forbidden`] for someone who is neither sender nor recipient.
    pub async fn find(&self, id: &str, user_id: &str) -> Result<MessageView, MessageError> {
        let view = self.repo.find(id).await?.ok_or(MessageError::NotFound)?;

        if !can_see(&view, user_id) {
            return Err(MessageError::Forbidden);
        }

        Ok(view)
    }

    /// Envia uma mensagem direta.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::RecipientNotFound`] for a recipient that does not exist
    /// and [`MessageError::Invalid`] for a body out of shape.
    pub async fn send(
        &self,
        sender_id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<MessageView, MessageError> {
        let novo = new_direct(corpo, sender_id)?;
        let destinatario = novo.recipient_id.clone().unwrap_or_default();

        if !self.repo.user_exists(&destinatario).await? {
            return Err(MessageError::RecipientNotFound);
        }

        Ok(self.repo.create(novo, now).await?)
    }

    /// Publica o aviso para todos.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::Invalid`] for a body out of shape and
    /// [`MessageError::Store`] for the database.
    pub async fn broadcast(
        &self,
        sender_id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<MessageView, MessageError> {
        let novo = new_broadcast(corpo, sender_id)?;

        Ok(self.repo.create_broadcast(novo, now).await?)
    }

    /// Marca como lida, com o mesmo recorte de acesso.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::NotFound`] or [`MessageError::Forbidden`] as [`Self::find`].
    pub async fn mark_read(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<MessageView, MessageError> {
        self.find(id, user_id).await?;
        self.repo.set_read(id, now).await?;

        self.repo.find(id).await?.ok_or(MessageError::NotFound)
    }

    /// Liga ou desliga a estrela.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::NotFound`] or [`MessageError::Forbidden`] as [`Self::find`].
    pub async fn toggle_star(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<MessageView, MessageError> {
        self.find(id, user_id).await?;
        self.repo.toggle_star(id, now).await?;

        self.repo.find(id).await?.ok_or(MessageError::NotFound)
    }

    /// Arquiva.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::NotFound`] or [`MessageError::Forbidden`] as [`Self::find`].
    pub async fn archive(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<MessageView, MessageError> {
        self.find(id, user_id).await?;
        self.repo.archive(id, now).await?;

        self.repo.find(id).await?.ok_or(MessageError::NotFound)
    }

    /// Apaga: da caixa do remetente quando é dele, da do destinatário no resto.
    ///
    /// # Errors
    ///
    /// Returns [`MessageError::NotFound`] or [`MessageError::Forbidden`] as [`Self::find`].
    pub async fn remove(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Result<String, MessageError> {
        let view = self.find(id, user_id).await?;
        let por_remetente = view.message.sender_id == user_id;

        self.repo.soft_delete(id, por_remetente, now).await?;

        Ok("Mensagem removida".to_owned())
    }
}

/// Se a pessoa pode ver a mensagem: destinatário, broadcast ou remetente.
fn can_see(view: &MessageView, user_id: &str) -> bool {
    let destinatario =
        view.message.recipient_id.as_deref() == Some(user_id) || view.message.is_broadcast;
    let remetente = view.message.sender_id == user_id;

    destinatario || remetente
}

/// Traduz o corpo do envio direto no comando do domínio.
///
/// # Errors
///
/// Returns [`MessageError::Invalid`] when the body is not an object or a field is missing.
pub fn new_direct(corpo: &Value, sender_id: &str) -> Result<NewMessage, MessageError> {
    let objeto = corpo
        .as_object()
        .ok_or(MessageError::Invalid("Corpo invalido"))?;

    let recipient_id =
        texto(objeto, "recipientId").ok_or(MessageError::Invalid("Destinatário é obrigatório"))?;

    Ok(NewMessage {
        sender_id: sender_id.to_owned(),
        recipient_id: Some(recipient_id),
        subject: texto(objeto, "subject").unwrap_or_default(),
        body: corpo_obrigatorio(objeto)?,
        is_broadcast: false,
    })
}

/// Traduz o corpo do broadcast no comando do domínio.
///
/// # Errors
///
/// Returns [`MessageError::Invalid`] when the body is not an object or `body` is missing.
pub fn new_broadcast(corpo: &Value, sender_id: &str) -> Result<NewMessage, MessageError> {
    let objeto = corpo
        .as_object()
        .ok_or(MessageError::Invalid("Corpo invalido"))?;

    Ok(NewMessage {
        sender_id: sender_id.to_owned(),
        recipient_id: None,
        subject: texto(objeto, "subject").unwrap_or_default(),
        body: corpo_obrigatorio(objeto)?,
        is_broadcast: true,
    })
}

/// O corpo da mensagem, que o banco exige.
fn corpo_obrigatorio(objeto: &Map<String, Value>) -> Result<String, MessageError> {
    texto(objeto, "body").ok_or(MessageError::Invalid("Corpo da mensagem é obrigatório"))
}

/// Um campo de texto opcional.
fn texto(objeto: &Map<String, Value>, chave: &str) -> Option<String> {
    objeto.get(chave).and_then(Value::as_str).map(str::to_owned)
}

/// O texto relativo do `formatTime` do Nest, com os mesmos cortes.
#[must_use]
pub fn relative_time(now: OffsetDateTime, created_at: OffsetDateTime) -> String {
    let minutos = (now - created_at).whole_minutes();

    if minutos < 1 {
        return "Agora".to_owned();
    }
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

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;
    use time::macros::datetime;

    use super::{MessageError, new_broadcast, new_direct, relative_time};

    #[test]
    fn a_direct_message_needs_a_recipient_and_a_body() {
        let nova = new_direct(
            &json!({ "recipientId": "u-2", "subject": "Oi", "body": "Tudo bem?" }),
            "u-1",
        )
        .unwrap();

        assert_eq!(nova.recipient_id.as_deref(), Some("u-2"));
        assert_eq!(nova.sender_id, "u-1");
        assert!(!nova.is_broadcast);

        assert_eq!(
            new_direct(&json!({ "subject": "Oi", "body": "x" }), "u-1"),
            Err(MessageError::Invalid("Destinatário é obrigatório"))
        );
        assert_eq!(
            new_direct(&json!({ "recipientId": "u-2" }), "u-1"),
            Err(MessageError::Invalid("Corpo da mensagem é obrigatório"))
        );
    }

    #[test]
    fn a_broadcast_has_no_recipient_and_an_empty_subject_by_default() {
        let nova = new_broadcast(&json!({ "body": "Aviso" }), "u-1").unwrap();

        assert!(nova.recipient_id.is_none());
        assert!(nova.is_broadcast);
        assert_eq!(nova.subject, "");
    }

    #[test]
    fn the_relative_time_follows_the_message_cuts() {
        let agora = datetime!(2026-12-30 12:00 UTC);

        assert_eq!(
            relative_time(agora, datetime!(2026-12-30 11:59:40 UTC)),
            "Agora"
        );
        assert_eq!(
            relative_time(agora, datetime!(2026-12-30 11:30 UTC)),
            "Há 30 min"
        );
        assert_eq!(
            relative_time(agora, datetime!(2026-12-30 09:00 UTC)),
            "Há 3h"
        );
        assert_eq!(
            relative_time(agora, datetime!(2026-12-29 09:00 UTC)),
            "Ontem"
        );
        assert_eq!(
            relative_time(agora, datetime!(2026-12-27 12:00 UTC)),
            "Há 3 dias"
        );
    }
}
