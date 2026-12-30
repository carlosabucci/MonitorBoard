//! Anexo privado: o registro do arquivo, com o balde fora daqui.
//!
//! O binário vive no balde de objetos; esta camada guarda o que a API precisa para
//! autorizar e conferir — de quem é, para que serve, o nome, o tipo real, o tamanho
//! e o hash. O upload é assinado e o binário não passa pela API: quem sobe é o
//! cliente, direto no balde.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Para que serve o anexo, no enum `AttachmentPurpose` do banco.
///
/// O propósito decide o teto de tamanho e os tipos aceitos: recibo e documento
/// aceitam imagem e PDF até 10 MB; avatar aceita imagem até 2 MB.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Purpose {
    /// Recibo de despesa (#958).
    Recibo,
    /// Documento com aceite (#962).
    Documento,
    /// Foto de perfil.
    Avatar,
}

impl Purpose {
    /// Os três propósitos.
    pub const ALL: [Self; 3] = [Self::Recibo, Self::Documento, Self::Avatar];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Recibo => "recibo",
            Self::Documento => "documento",
            Self::Avatar => "avatar",
        }
    }

    /// O propósito a partir do texto do corpo ou do banco.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|proposito| proposito.as_str() == raw)
    }

    /// O maior arquivo aceito, em bytes.
    #[must_use]
    pub const fn max_bytes(self) -> i64 {
        match self {
            Self::Recibo | Self::Documento => 10 * 1024 * 1024,
            Self::Avatar => 2 * 1024 * 1024,
        }
    }

    /// Os tipos aceitos, pelo tipo real do arquivo (não pelo declarado).
    #[must_use]
    pub fn aceita(self, content_type: &str) -> bool {
        match self {
            Self::Recibo | Self::Documento => {
                matches!(
                    content_type,
                    "image/jpeg" | "image/png" | "image/webp" | "application/pdf"
                )
            }
            Self::Avatar => matches!(content_type, "image/jpeg" | "image/png" | "image/webp"),
        }
    }
}

/// Um anexo como o banco o guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Attachment {
    /// Id.
    pub id: String,
    /// Quem subiu: é a base da permissão de leitura.
    pub owner_id: String,
    /// Para que serve.
    pub purpose: Purpose,
    /// Caminho no balde: `<purpose>/<aaaa>/<mm>/<uuid>`.
    pub key: String,
    /// Nome original, só para exibir.
    pub filename: String,
    /// Tipo real, conferido pelos primeiros bytes.
    pub content_type: String,
    /// Tamanho em bytes.
    pub byte_size: i64,
    /// Hash do arquivo, quando o upload foi completado.
    pub sha256: Option<String>,
    /// Criação da linha (o upload pode ainda não ter acontecido).
    pub created_at: OffsetDateTime,
    /// Quando o cliente confirmou o upload.
    pub completed_at: Option<OffsetDateTime>,
    /// Marca lógica do apagar.
    pub deleted_at: Option<OffsetDateTime>,
}

impl Attachment {
    /// Se o upload já foi confirmado.
    #[must_use]
    pub fn esta_completo(&self) -> bool {
        self.completed_at.is_some()
    }
}

/// O que a assinatura de upload pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAttachment {
    /// Quem sobe.
    pub owner_id: String,
    /// Para que serve.
    pub purpose: Purpose,
    /// Caminho no balde, já montado pelo serviço.
    pub key: String,
    /// Nome original.
    pub filename: String,
    /// Tipo declarado; o `complete` confere o real.
    pub content_type: String,
    /// Tamanho declarado; o `complete` confere.
    pub byte_size: i64,
}

/// Falha do store de anexo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AttachmentStoreError {
    /// O anexo não existe (ou foi apagado).
    #[error("Anexo não encontrado")]
    NotFound,
    /// O upload já tinha sido confirmado.
    #[error("Anexo já completado")]
    Conflict,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
}

/// O que o serviço de anexo precisa do banco.
pub trait AttachmentRepository: Send + Sync {
    /// Cria a linha pendente e devolve o que ficou gravado.
    fn create(
        &self,
        novo: NewAttachment,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Attachment, AttachmentStoreError>> + Send + '_>>;

    /// Um anexo pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Attachment, AttachmentStoreError>> + Send + '_>>;

    /// Confirma o upload, gravando o hash e o tamanho conferidos.
    ///
    /// O `UPDATE` condicional em `completedAt IS NULL` é a trava: dois `complete`
    /// não regravam o hash, e o segundo recebe [`AttachmentStoreError::Conflict`].
    fn complete(
        &self,
        id: &str,
        sha256: &str,
        byte_size: i64,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Attachment, AttachmentStoreError>> + Send + '_>>;

    /// Marca o anexo como apagado.
    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), AttachmentStoreError>> + Send + '_>>;
}
