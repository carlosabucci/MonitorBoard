//! Resposta das rotas de comunicados, com os nomes que o app já lê.
//!
//! A ordem dos campos é a do Prisma (escalares, a chave estrangeira e as datas por
//! último), porque a comparação do contrato vê a ordem das chaves.

use monitorboard_domain::{Announcement, AnnouncementTemplate};
use monitorboard_http::time::iso8601;
use serde::Serialize;

/// Um comunicado na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct AnnouncementResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Etiqueta.
    pub tag: String,
    /// Fundo da etiqueta.
    #[serde(rename = "tagBg")]
    pub tag_bg: String,
    /// Cor do texto da etiqueta.
    #[serde(rename = "tagColor")]
    pub tag_color: String,
    /// Fixado no topo.
    pub pinned: bool,
    /// Quem publicou.
    #[serde(rename = "authorId")]
    pub author_id: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

/// O detalhe de um comunicado: o registro, ou `{}` quando o id não existe.
///
/// O `TransformInterceptor` do Nest troca o `null` do `findUnique` por `{}`, então a
/// rota responde objeto vazio em vez de `null`.
#[derive(Debug, Serialize)]
#[serde(untagged)]
pub enum AnnouncementDetail {
    /// O comunicado encontrado.
    Encontrado(Box<AnnouncementResponse>),
    /// O id não existe: o interceptor devolve `{}`.
    Ausente(AnnouncementAusente),
}

/// O objeto vazio que o interceptor devolve no lugar do `null`.
#[derive(Debug, Serialize)]
pub struct AnnouncementAusente {}

impl From<&Announcement> for AnnouncementResponse {
    fn from(comunicado: &Announcement) -> Self {
        Self {
            id: comunicado.id.clone(),
            title: comunicado.title.clone(),
            body: comunicado.body.clone(),
            tag: comunicado.tag.clone(),
            tag_bg: comunicado.tag_bg.clone(),
            tag_color: comunicado.tag_color.clone(),
            pinned: comunicado.pinned,
            author_id: comunicado.author_id.clone(),
            created_at: iso8601(comunicado.created_at),
            updated_at: iso8601(comunicado.updated_at),
        }
    }
}

/// Um modelo de comunicado na resposta.
#[derive(Debug, Clone, Serialize)]
pub struct TemplateResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Etiqueta.
    pub tag: String,
    /// Fundo da etiqueta.
    #[serde(rename = "tagBg")]
    pub tag_bg: String,
    /// Cor do texto da etiqueta.
    #[serde(rename = "tagColor")]
    pub tag_color: String,
    /// Canal sugerido.
    pub channel: Option<String>,
    /// Público sugerido.
    pub audience: Option<String>,
    /// Quem criou.
    #[serde(rename = "createdById")]
    pub created_by_id: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
}

impl From<&AnnouncementTemplate> for TemplateResponse {
    fn from(modelo: &AnnouncementTemplate) -> Self {
        Self {
            id: modelo.id.clone(),
            title: modelo.title.clone(),
            body: modelo.body.clone(),
            tag: modelo.tag.clone(),
            tag_bg: modelo.tag_bg.clone(),
            tag_color: modelo.tag_color.clone(),
            channel: modelo.channel.clone(),
            audience: modelo.audience.clone(),
            created_by_id: modelo.created_by_id.clone(),
            created_at: iso8601(modelo.created_at),
            updated_at: iso8601(modelo.updated_at),
        }
    }
}
