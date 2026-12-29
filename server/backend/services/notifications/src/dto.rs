//! Resposta das rotas de notificações, com os nomes que o app já lê.
//!
//! A ordem é a do Prisma (escalares e depois a relação), com o `time` que o Nest
//! acrescenta no fim.

use monitorboard_http::time::iso8601;
use serde::Serialize;

use crate::service::NotificationView;

/// Uma notificação na lista.
#[derive(Debug, Clone, Serialize)]
pub struct NotificationResponse {
    /// Id.
    pub id: String,
    /// Destinatário.
    #[serde(rename = "userId")]
    pub user_id: String,
    /// Título.
    pub title: String,
    /// Corpo.
    pub body: String,
    /// Tipo.
    pub r#type: String,
    /// Se ainda não foi lida.
    #[serde(rename = "isNew")]
    pub is_new: bool,
    /// Ícone.
    pub icon: String,
    /// Fundo do ícone.
    #[serde(rename = "iconBg")]
    pub icon_bg: String,
    /// Cor do ícone.
    #[serde(rename = "iconColor")]
    pub icon_color: String,
    /// Quando foi lida.
    #[serde(rename = "readAt")]
    pub read_at: Option<String>,
    /// Rota que o app abre.
    pub link: Option<String>,
    /// Evento de calendário que gerou o aviso.
    #[serde(rename = "calendarEventId")]
    pub calendar_event_id: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Texto relativo que a tela mostra.
    pub time: String,
}

impl From<&NotificationView> for NotificationResponse {
    fn from(view: &NotificationView) -> Self {
        Self {
            id: view.notification.id.clone(),
            user_id: view.notification.user_id.clone(),
            title: view.notification.title.clone(),
            body: view.notification.body.clone(),
            r#type: view.notification.kind.clone(),
            is_new: view.notification.is_new,
            icon: view.notification.icon.clone(),
            icon_bg: view.notification.icon_bg.clone(),
            icon_color: view.notification.icon_color.clone(),
            read_at: view.notification.read_at.map(iso8601),
            link: view.notification.link.clone(),
            calendar_event_id: view.notification.calendar_event_id.clone(),
            created_at: iso8601(view.notification.created_at),
            time: view.time.clone(),
        }
    }
}

/// A contagem de não lidas.
#[derive(Debug, Clone, Serialize)]
pub struct UnreadCountResponse {
    /// Quantas.
    pub count: i64,
}

/// Quantas linhas a marcação mudou: o `BatchPayload` do Prisma.
#[derive(Debug, Clone, Serialize)]
pub struct MarkedResponse {
    /// Linhas afetadas.
    pub count: u64,
}
