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

/// Um modelo de comunicado: o texto que se repete, sem ser comunicado publicado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AnnouncementTemplate {
    /// Id.
    pub id: String,
    /// Título sugerido.
    pub title: String,
    /// Corpo sugerido.
    pub body: String,
    /// Etiqueta sugerida.
    pub tag: String,
    /// Fundo da etiqueta.
    pub tag_bg: String,
    /// Cor do texto da etiqueta.
    pub tag_color: String,
    /// Canal sugerido ("e-mail", "app"), quando o modelo diz.
    pub channel: Option<String>,
    /// Público sugerido, quando o modelo diz.
    pub audience: Option<String>,
    /// Quem criou.
    pub created_by_id: Option<String>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// O modelo que está sendo criado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewAnnouncementTemplate {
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
    /// Canal sugerido.
    pub channel: Option<String>,
    /// Público sugerido.
    pub audience: Option<String>,
    /// Quem criou.
    pub created_by_id: String,
}

/// O que a edição faz com um campo de sugestão do modelo.
///
/// Três estados, e não `Option<Option<String>>`: ausente no corpo é "não mexe", vazio é
/// "tira a sugestão", e com texto é "troca". Sem os três, limpar um campo seria impossível.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Ajuste {
    /// Não mexe.
    #[default]
    Manter,
    /// Tira a sugestão.
    Limpar,
    /// Troca pela nova.
    Definir(String),
}

/// O que a edição do modelo pode mudar. `None` não mexe; texto vazio limpa.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TemplateChange {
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
    /// Canal sugerido.
    pub channel: Ajuste,
    /// Público sugerido.
    pub audience: Ajuste,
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

/// A porta dos modelos de comunicado.
pub trait AnnouncementTemplateRepository: Send + Sync {
    /// Os modelos, do mais novo para o mais antigo.
    fn list(
        &self,
    ) -> Pin<
        Box<
            dyn Future<Output = Result<Vec<AnnouncementTemplate>, AnnouncementStoreError>>
                + Send
                + '_,
        >,
    >;

    /// O modelo pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<
        Box<
            dyn Future<Output = Result<Option<AnnouncementTemplate>, AnnouncementStoreError>>
                + Send
                + '_,
        >,
    >;

    /// Grava um modelo novo.
    fn create(
        &self,
        novo: NewAnnouncementTemplate,
        now: OffsetDateTime,
    ) -> Pin<
        Box<dyn Future<Output = Result<AnnouncementTemplate, AnnouncementStoreError>> + Send + '_>,
    >;

    /// Aplica a edição e devolve o modelo novo.
    fn update(
        &self,
        id: &str,
        change: TemplateChange,
        now: OffsetDateTime,
    ) -> Pin<
        Box<dyn Future<Output = Result<AnnouncementTemplate, AnnouncementStoreError>> + Send + '_>,
    >;

    /// Apaga o modelo. Comunicado publicado não depende dele.
    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), AnnouncementStoreError>> + Send + '_>>;
}
