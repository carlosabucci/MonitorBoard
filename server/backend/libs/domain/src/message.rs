//! Mensagens: a caixa de entrada, as enviadas e o aviso para todo mundo.
//!
//! Broadcast é uma linha só, com `is_broadcast` e sem destinatário: quem lê a caixa de
//! entrada recebe a mesma linha de todo remetente que não seja ele mesmo. O módulo não
//! decide nada disso — repete o `messages.service.ts`, inclusive o `senderDeleted` do
//! remetente e o `deletedAt` do destinatário.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Quem enviou, no recorte do `SENDER_SELECT` do Nest.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MessageSender {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Cargo.
    pub role_name: String,
    /// Área.
    pub dept: String,
}

/// Quem recebeu, no recorte do `RECIPIENT_SELECT` das enviadas.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MessageRecipient {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Cargo.
    pub role_name: String,
    /// Área.
    pub dept: String,
}

/// Uma mensagem como o banco a guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Message {
    /// Id.
    pub id: String,
    /// Assunto.
    pub subject: String,
    /// Corpo.
    pub body: String,
    /// Remetente.
    pub sender_id: String,
    /// Destinatário; nulo no broadcast.
    pub recipient_id: Option<String>,
    /// Se é aviso para todos.
    pub is_broadcast: bool,
    /// O remetente apagou da caixa dele.
    pub sender_deleted: bool,
    /// Quando o destinatário leu.
    pub read_at: Option<OffsetDateTime>,
    /// Quando o destinatário marcou com estrela.
    pub starred_at: Option<OffsetDateTime>,
    /// Quando o destinatário arquivou.
    pub archived_at: Option<OffsetDateTime>,
    /// Quando o destinatário apagou.
    pub deleted_at: Option<OffsetDateTime>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// A mensagem com quem a enviou e quem a recebeu, quando a consulta trouxe.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MessageView {
    /// A linha.
    pub message: Message,
    /// Remetente.
    pub sender: Option<MessageSender>,
    /// Destinatário.
    pub recipient: Option<MessageRecipient>,
}

/// O que o envio pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewMessage {
    /// Remetente: o dono da sessão.
    pub sender_id: String,
    /// Destinatário; `None` no broadcast.
    pub recipient_id: Option<String>,
    /// Assunto.
    pub subject: String,
    /// Corpo.
    pub body: String,
    /// Se é aviso para todos.
    pub is_broadcast: bool,
}

/// Falha ao ler ou gravar mensagens.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum MessageStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// A mensagem não existe.
    #[error("mensagem não encontrada")]
    NotFound,
}

/// Port: mensagens. O adapter vive na borda.
pub trait MessageRepository: Send + Sync {
    /// A caixa de entrada: as diretas para a pessoa e os avisos dos outros.
    ///
    /// `limit` e `offset` são a janela da página; a caixa era um teto fixo de 100 e quem
    /// tinha mais mensagens não sabia que faltavam (#1223).
    fn inbox(
        &self,
        user_id: &str,
        limit: i64,
        offset: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<MessageView>, MessageStoreError>> + Send + '_>>;

    /// As enviadas pela pessoa, menos as que ela apagou da própria caixa.
    fn sent(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<MessageView>, MessageStoreError>> + Send + '_>>;

    /// Quantas da caixa de entrada ainda não foram lidas.
    fn unread_count(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i64, MessageStoreError>> + Send + '_>>;

    /// Uma mensagem pelo id, com remetente e destinatário.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<MessageView>, MessageStoreError>> + Send + '_>>;

    /// Se a conta existe, para o envio direto.
    fn user_exists(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, MessageStoreError>> + Send + '_>>;

    /// Grava a mensagem direta.
    fn create(
        &self,
        novo: NewMessage,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<MessageView, MessageStoreError>> + Send + '_>>;

    /// Grava o aviso para todos e as notificações de cada conta ativa.
    fn create_broadcast(
        &self,
        novo: NewMessage,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<MessageView, MessageStoreError>> + Send + '_>>;

    /// Marca como lida.
    fn set_read(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>>;

    /// Liga ou desliga a estrela, conforme o estado atual.
    fn toggle_star(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>>;

    /// Arquiva.
    fn archive(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>>;

    /// Apaga: do remetente quando é dele, do destinatário no resto.
    fn soft_delete(
        &self,
        id: &str,
        by_sender: bool,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), MessageStoreError>> + Send + '_>>;
}
