//! Notificações: o aviso que o app mostra no menu e a contagem de não lidas.
//!
//! Toda leitura é escopada ao destinatário: nenhuma rota aceita o `userId` do
//! cliente. Marcar como lida só toca a linha do próprio destinatário.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Um aviso, como a tabela guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Notification {
    /// Identificador.
    pub id: String,
    /// Quem recebe.
    pub user_id: String,
    /// Título curto.
    pub title: String,
    /// Corpo do aviso.
    pub body: String,
    /// `type` no Prisma: `message`, `task`, `project`, `system`, `mention`,
    /// `approval`, `alert` ou `calendar`.
    pub kind: String,
    /// Se ainda não foi lida.
    pub is_new: bool,
    /// Ícone do aviso.
    pub icon: String,
    /// Fundo do ícone.
    pub icon_bg: String,
    /// Cor do ícone.
    pub icon_color: String,
    /// Quando foi lida; `None` enquanto não foi.
    pub read_at: Option<OffsetDateTime>,
    /// Rota que o app abre ao tocar.
    pub link: Option<String>,
    /// Evento de calendário que gerou o aviso, quando houver.
    pub calendar_event_id: Option<String>,
    /// Criação.
    pub created_at: OffsetDateTime,
}

/// Falha ao ler ou gravar notificações.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum NotificationStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// Uma coluna voltou com valor que o domínio não conhece: o schema divergiu.
    #[error("valor inesperado em {column}: {value}")]
    Corrupt {
        /// Coluna que voltou com o valor desconhecido.
        column: &'static str,
        /// O valor que voltou.
        value: String,
    },
}

/// O que o módulo precisa do banco.
pub trait NotificationRepository: Send + Sync {
    /// As últimas 50 notificações de uma pessoa, da mais nova para a mais antiga.
    fn list(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Notification>, NotificationStoreError>> + Send + '_>>;

    /// Quantas notificações da pessoa ainda não foram lidas.
    fn unread_count(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i64, NotificationStoreError>> + Send + '_>>;

    /// Marca uma notificação da pessoa como lida e devolve quantas linhas mudaram.
    fn mark_read(
        &self,
        id: &str,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, NotificationStoreError>> + Send + '_>>;

    /// Marca todas as não lidas da pessoa e devolve quantas linhas mudaram.
    fn mark_all_read(
        &self,
        user_id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<u64, NotificationStoreError>> + Send + '_>>;
}
