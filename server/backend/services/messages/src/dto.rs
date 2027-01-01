//! Resposta das rotas de mensagem, com os nomes que o app já lê.
//!
//! São três formas, como no Nest: a linha da caixa de entrada (`formatInbox`), a das
//! enviadas (`formatSent`) e a mensagem crua que `GET :id`, o envio e o broadcast
//! devolvem. As três rotas de estado (ler, estrela, arquivo) devolvem a mensagem sem os
//! recortes de pessoa, porque é o que o `prisma.message.update` sem `include` devolve.

use monitorboard_domain::{Message, MessageRecipient, MessageSender};
use monitorboard_http::time::iso8601;
use serde::Serialize;

use crate::service::InboxView;

/// Quem enviou, no recorte da caixa de entrada.
#[derive(Debug, Clone, Serialize)]
pub struct SenderResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Cargo.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Área.
    pub dept: String,
}

/// Quem recebeu, no recorte das enviadas.
#[derive(Debug, Clone, Serialize)]
pub struct RecipientResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Cargo.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Área.
    pub dept: String,
}

/// Uma linha da caixa de entrada.
///
/// Os quatro booleanos são do contrato do `formatInbox`: o app pinta a linha com eles,
/// e trocar por enum mudaria o JSON.
#[allow(clippy::struct_excessive_bools)]
#[derive(Debug, Clone, Serialize)]
pub struct InboxResponse {
    /// Id.
    pub id: String,
    /// Assunto.
    pub subject: String,
    /// As primeiras 120 letras do corpo, em uma linha.
    ///
    /// A lista não leva mais o corpo inteiro: ele fica no `GET /messages/:id`, que o
    /// painel busca quando a mensagem abre. A aba de menções procura nas 120 letras da
    /// prévia até a API ter campo de menção.
    pub preview: String,
    /// Se é aviso para todos.
    #[serde(rename = "isBroadcast")]
    pub is_broadcast: bool,
    /// Se ainda não foi lida.
    pub unread: bool,
    /// Se está com estrela.
    pub starred: bool,
    /// Se está arquivada.
    pub archived: bool,
    /// Se o destinatário apagou.
    pub deleted: bool,
    /// Texto relativo.
    pub time: String,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Pasta.
    pub folder: &'static str,
    /// Quem enviou.
    pub sender: Option<SenderResponse>,
}

/// Uma linha das enviadas.
#[derive(Debug, Clone, Serialize)]
pub struct SentResponse {
    /// Id.
    pub id: String,
    /// Assunto.
    pub subject: String,
    /// Corpo.
    pub body: String,
    /// Se é aviso para todos.
    #[serde(rename = "isBroadcast")]
    pub is_broadcast: bool,
    /// Texto relativo.
    pub time: String,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Pasta.
    pub folder: &'static str,
    /// Quem recebeu; nulo no broadcast.
    pub recipient: Option<RecipientResponse>,
}

/// A mensagem crua, como o Nest devolve o `Message` do Prisma.
#[derive(Debug, Clone, Serialize)]
pub struct MessageResponse {
    /// Id.
    pub id: String,
    /// Assunto.
    pub subject: String,
    /// Corpo.
    pub body: String,
    /// Remetente.
    #[serde(rename = "senderId")]
    pub sender_id: String,
    /// Destinatário.
    #[serde(rename = "recipientId")]
    pub recipient_id: Option<String>,
    /// Se é aviso para todos.
    #[serde(rename = "isBroadcast")]
    pub is_broadcast: bool,
    /// O remetente apagou da caixa dele.
    #[serde(rename = "senderDeleted")]
    pub sender_deleted: bool,
    /// Quando foi lida.
    #[serde(rename = "readAt")]
    pub read_at: Option<String>,
    /// Quando ganhou estrela.
    #[serde(rename = "starredAt")]
    pub starred_at: Option<String>,
    /// Quando foi arquivada.
    #[serde(rename = "archivedAt")]
    pub archived_at: Option<String>,
    /// Quando o destinatário apagou.
    #[serde(rename = "deletedAt")]
    pub deleted_at: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl From<&Message> for MessageResponse {
    fn from(mensagem: &Message) -> Self {
        Self {
            id: mensagem.id.clone(),
            subject: mensagem.subject.clone(),
            body: mensagem.body.clone(),
            sender_id: mensagem.sender_id.clone(),
            recipient_id: mensagem.recipient_id.clone(),
            is_broadcast: mensagem.is_broadcast,
            sender_deleted: mensagem.sender_deleted,
            read_at: mensagem.read_at.map(iso8601),
            starred_at: mensagem.starred_at.map(iso8601),
            archived_at: mensagem.archived_at.map(iso8601),
            deleted_at: mensagem.deleted_at.map(iso8601),
            created_at: iso8601(mensagem.created_at),
            updated_at: iso8601(mensagem.updated_at),
        }
    }
}

/// A mensagem com remetente e destinatário: `GET :id`, envio e broadcast.
#[derive(Debug, Clone, Serialize)]
pub struct MessageDetailResponse {
    /// Os campos da mensagem, na ordem do Prisma.
    #[serde(flatten)]
    pub message: MessageResponse,
    /// Quem enviou.
    pub sender: Option<SenderResponse>,
    /// Quem recebeu.
    pub recipient: Option<RecipientResponse>,
}

impl From<&monitorboard_domain::MessageView> for MessageDetailResponse {
    fn from(view: &monitorboard_domain::MessageView) -> Self {
        Self {
            message: MessageResponse::from(&view.message),
            sender: view.sender.as_ref().map(sender_response),
            recipient: view.recipient.as_ref().map(recipient_response),
        }
    }
}

/// Quantas letras do corpo vão no `preview` da lista.
pub const PREVIEW: usize = 120;

/// As primeiras 120 letras do corpo, em uma linha só, com reticências quando corta.
///
/// A conta é a mesma do Nest: colapsa todo espaço em um, corta em 120 e põe `…`. O
/// corpo curto vai inteiro, sem reticências.
#[must_use]
pub fn preview(body: &str) -> String {
    let linha = body.split_whitespace().collect::<Vec<_>>().join(" ");

    if linha.chars().count() > PREVIEW {
        let mut cortado: String = linha.chars().take(PREVIEW).collect();
        cortado.push('…');

        return cortado;
    }

    linha
}

impl From<&InboxView> for InboxResponse {
    fn from(view: &InboxView) -> Self {
        let mensagem = &view.view.message;

        Self {
            id: mensagem.id.clone(),
            subject: mensagem.subject.clone(),
            preview: preview(&mensagem.body),
            is_broadcast: mensagem.is_broadcast,
            unread: mensagem.read_at.is_none(),
            starred: mensagem.starred_at.is_some(),
            archived: mensagem.archived_at.is_some(),
            deleted: mensagem.deleted_at.is_some(),
            time: view.time.clone(),
            created_at: iso8601(mensagem.created_at),
            folder: "inbox",
            sender: view.view.sender.as_ref().map(sender_response),
        }
    }
}

impl From<&InboxView> for SentResponse {
    fn from(view: &InboxView) -> Self {
        let mensagem = &view.view.message;

        Self {
            id: mensagem.id.clone(),
            subject: mensagem.subject.clone(),
            body: mensagem.body.clone(),
            is_broadcast: mensagem.is_broadcast,
            time: view.time.clone(),
            created_at: iso8601(mensagem.created_at),
            folder: "sent",
            recipient: view.view.recipient.as_ref().map(recipient_response),
        }
    }
}

/// O remetente no formato da resposta.
fn sender_response(sender: &MessageSender) -> SenderResponse {
    SenderResponse {
        id: sender.id.clone(),
        name: sender.name.clone(),
        initials: sender.initials.clone(),
        avatar_gradient: sender.avatar_gradient.clone(),
        role_name: sender.role_name.clone(),
        dept: sender.dept.clone(),
    }
}

/// O destinatário no formato da resposta.
fn recipient_response(recipient: &MessageRecipient) -> RecipientResponse {
    RecipientResponse {
        id: recipient.id.clone(),
        name: recipient.name.clone(),
        initials: recipient.initials.clone(),
        avatar_gradient: recipient.avatar_gradient.clone(),
        role_name: recipient.role_name.clone(),
        dept: recipient.dept.clone(),
    }
}
