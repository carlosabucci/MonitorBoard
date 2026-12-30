//! Resposta da rota de atividade, com os nomes que o app já lê.

use monitorboard_domain::ActivityUser;
use monitorboard_http::time::iso8601;
use serde::Serialize;

use crate::service::ActivityView;

/// Quem gerou a linha.
#[derive(Debug, Clone, Serialize)]
pub struct ActivityUserResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

/// Uma linha do feed.
#[derive(Debug, Clone, Serialize)]
pub struct ActivityResponse {
    /// Id.
    pub id: String,
    /// O que aconteceu.
    pub text: String,
    /// Partes em negrito.
    #[serde(rename = "boldParts")]
    pub bold_parts: Vec<String>,
    /// Cor do ponto.
    #[serde(rename = "dotColor")]
    pub dot_color: String,
    /// Texto relativo que a tela mostra.
    pub time: String,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Quem gerou, quando ainda existe.
    pub user: Option<ActivityUserResponse>,
}

impl From<&ActivityView> for ActivityResponse {
    fn from(view: &ActivityView) -> Self {
        Self {
            id: view.activity.id.clone(),
            text: view.activity.text.clone(),
            bold_parts: view.activity.bold_parts.clone(),
            dot_color: view.activity.dot_color.clone(),
            time: view.time.clone(),
            created_at: iso8601(view.activity.created_at),
            user: view.activity.user.as_ref().map(user_response),
        }
    }
}

/// O autor no formato da resposta.
fn user_response(user: &ActivityUser) -> ActivityUserResponse {
    ActivityUserResponse {
        id: user.id.clone(),
        name: user.name.clone(),
        initials: user.initials.clone(),
        avatar_gradient: user.avatar_gradient.clone(),
    }
}
