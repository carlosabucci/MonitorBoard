//! Corpo e resposta das rotas de calendário, com os nomes que o app já lê.

use monitorboard_domain::{CalendarEvent, CalendarParticipant, CalendarPerson};
use monitorboard_http::time::iso8601;
use serde::Serialize;

/// O feed criado, com a URL que o cliente assina.
///
/// A URL sai só aqui: o banco guarda o token, não o endereço, e pedir de novo rotaciona.
#[derive(Debug, Clone, Serialize)]
pub struct FeedResponse {
    /// A URL completa do feed.
    pub url: String,
    /// Quando foi criado.
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

/// Um evento na resposta, com o `eventSelect` do Nest.
#[derive(Debug, Clone, Serialize)]
pub struct CalendarEventResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Descrição.
    pub description: Option<String>,
    /// Dia, `AAAA-MM-DD`.
    pub date: String,
    /// Início, `HH:MM`.
    pub time: Option<String>,
    /// Fim, `HH:MM`.
    #[serde(rename = "endTime")]
    pub end_time: Option<String>,
    /// Cor na grade.
    pub color: String,
    /// Tipo.
    #[serde(rename = "type")]
    pub event_type: &'static str,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: Option<String>,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: Option<String>,
    /// Quem criou.
    pub creator: Option<CreatorResponse>,
    /// Quem participa.
    pub attendees: Vec<AttendeeResponse>,
}

/// Quem criou o evento.
#[derive(Debug, Clone, Serialize)]
pub struct CreatorResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
}

/// Um participante do evento.
#[derive(Debug, Clone, Serialize)]
pub struct AttendeeResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

impl From<&CalendarPerson> for CreatorResponse {
    fn from(pessoa: &CalendarPerson) -> Self {
        Self {
            id: pessoa.id.clone(),
            name: pessoa.name.clone(),
            initials: pessoa.initials.clone(),
        }
    }
}

impl From<&CalendarParticipant> for AttendeeResponse {
    fn from(participante: &CalendarParticipant) -> Self {
        Self {
            id: participante.id.clone(),
            name: participante.name.clone(),
            initials: participante.initials.clone(),
            avatar_gradient: participante.avatar_gradient.clone(),
        }
    }
}

impl From<&CalendarEvent> for CalendarEventResponse {
    fn from(evento: &CalendarEvent) -> Self {
        Self {
            id: evento.id.clone(),
            title: evento.title.clone(),
            description: evento.description.clone(),
            date: evento.date.clone(),
            time: evento.time.clone(),
            end_time: evento.end_time.clone(),
            color: evento.color.clone(),
            event_type: evento.event_type.as_str(),
            created_at: evento.created_at.map(iso8601),
            updated_at: evento.updated_at.map(iso8601),
            creator: evento.creator.as_ref().map(CreatorResponse::from),
            attendees: evento
                .attendees
                .iter()
                .map(AttendeeResponse::from)
                .collect(),
        }
    }
}
