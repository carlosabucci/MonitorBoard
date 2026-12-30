//! Comunicados: o aviso da empresa, com etiqueta e fixação.
//!
//! O Nest grava o comunicado e, no mesmo pedido, uma linha de `Activity`
//! ("publicou o comunicado {...}") que a tela de atividade lê. O módulo não calcula
//! nada: devolve o que o banco tem, como o `announcements.service.ts`.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Um comunicado como o banco o guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Announcement {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Etiqueta.
    pub tag: String,
    /// Fundo da etiqueta.
    pub tag_bg: String,
    /// Cor do texto da etiqueta.
    pub tag_color: String,
    /// Fixado no topo da lista.
    pub pinned: bool,
    /// Quem publicou.
    pub author_id: Option<String>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// O que a criação pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAnnouncement {
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Etiqueta.
    pub tag: String,
    /// Fundo da etiqueta.
    pub tag_bg: String,
    /// Cor do texto da etiqueta.
    pub tag_color: String,
    /// Fixado no topo.
    pub pinned: bool,
    /// Quem publicou: o dono da sessão.
    pub author_id: String,
}

/// O que a edição pode mudar. `None` não mexe.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AnnouncementChange {
    /// Título.
    pub title: Option<String>,
    /// Corpo.
    pub body: Option<String>,
    /// Etiqueta.
    pub tag: Option<String>,
    /// Fundo da etiqueta.
    pub tag_bg: Option<String>,
    /// Cor do texto da etiqueta.
    pub tag_color: Option<String>,
    /// Fixado no topo.
    pub pinned: Option<bool>,
}

/// Falha ao ler ou gravar comunicados.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AnnouncementStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// O comunicado não existe.
    #[error("comunicado não encontrado")]
    NotFound,
}

/// Port: comunicados. O adapter vive na borda.
pub trait AnnouncementRepository: Send + Sync {
    /// Todos os comunicados: fixados primeiro, depois os mais recentes.
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Announcement>, AnnouncementStoreError>> + Send + '_>>;

    /// Um comunicado pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<
        Box<dyn Future<Output = Result<Option<Announcement>, AnnouncementStoreError>> + Send + '_>,
    >;

    /// Grava o comunicado e a linha de atividade da publicação.
    fn create(
        &self,
        novo: NewAnnouncement,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Announcement, AnnouncementStoreError>> + Send + '_>>;

    /// Aplica a edição e devolve o comunicado novo.
    fn update(
        &self,
        id: &str,
        change: AnnouncementChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Announcement, AnnouncementStoreError>> + Send + '_>>;

    /// Apaga o comunicado.
    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), AnnouncementStoreError>> + Send + '_>>;
}
