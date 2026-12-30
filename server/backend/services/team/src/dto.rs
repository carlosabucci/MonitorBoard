//! O que as rotas do time devolvem, no formato do Nest.

use monitorboard_domain::{PersonComment, RoleName, TeamMember, TeamStats};
use serde::Serialize;

/// Um membro do time.
#[derive(Debug, Clone, Serialize)]
pub struct TeamMemberResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Área.
    pub dept: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Foto, quando existe.
    #[serde(rename = "avatarUrl")]
    pub avatar_url: Option<String>,
    /// Presença.
    pub status: &'static str,
    /// Cargo, no texto do banco.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Último login.
    #[serde(rename = "lastLoginAt")]
    pub last_login_at: Option<String>,
    /// E-mail.
    pub email: String,
    /// Desde quando está na empresa.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Rótulo do cargo, como a tela mostra.
    pub role: String,
    /// Fundo do rótulo.
    #[serde(rename = "roleBg")]
    pub role_bg: String,
    /// Cor do rótulo.
    #[serde(rename = "roleColor")]
    pub role_color: &'static str,
}

impl From<&TeamMember> for TeamMemberResponse {
    fn from(membro: &TeamMember) -> Self {
        // Cargo fora da lista cai no texto cru e na cor padrão, como no `ROLE_META`
        // do Nest: `meta?.label || roleName`, `meta?.color || var(--blue)`.
        let meta = RoleName::from_db(&membro.role_name);

        Self {
            id: membro.id.clone(),
            name: membro.name.clone(),
            initials: membro.initials.clone(),
            dept: membro.dept.clone(),
            avatar_gradient: membro.avatar_gradient.clone(),
            avatar_url: membro.avatar_url.clone(),
            status: membro.status.as_str(),
            role_name: membro.role_name.clone(),
            last_login_at: membro.last_login_at.map(iso8601),
            email: membro.email.clone(),
            created_at: iso8601(membro.created_at),
            role: meta.map_or_else(
                || membro.role_name.clone(),
                |cargo| cargo.label().to_owned(),
            ),
            role_bg: meta.map_or_else(
                || "var(--blue-tint)".to_owned(),
                |cargo| format!("{}1a", cargo.color()),
            ),
            role_color: meta.map_or("var(--blue)", RoleName::color),
        }
    }
}

/// Os contadores do topo da página.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct TeamStatsResponse {
    /// Contas ativas.
    pub total: i64,
    /// Online.
    pub online: i64,
    /// Ausentes.
    pub away: i64,
    /// Offline.
    pub offline: i64,
    /// Convidadas sem cargo.
    pub pending: i64,
}

impl From<&TeamStats> for TeamStatsResponse {
    fn from(stats: &TeamStats) -> Self {
        Self {
            total: stats.total,
            online: stats.online,
            away: stats.away,
            offline: stats.offline,
            pending: stats.pending,
        }
    }
}

/// Quem escreveu um comentário.
#[derive(Debug, Clone, Serialize)]
pub struct CommentAuthorResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Foto, quando existe.
    #[serde(rename = "avatarUrl")]
    pub avatar_url: Option<String>,
}

/// Um comentário da página da pessoa.
#[derive(Debug, Clone, Serialize)]
pub struct PersonCommentResponse {
    /// Id.
    pub id: String,
    /// Texto.
    pub body: String,
    /// Quando foi escrito.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Quem escreveu.
    pub author: Option<CommentAuthorResponse>,
}

impl From<&PersonComment> for PersonCommentResponse {
    fn from(comentario: &PersonComment) -> Self {
        Self {
            id: comentario.id.clone(),
            body: comentario.body.clone(),
            created_at: iso8601(comentario.created_at),
            author: comentario
                .author
                .as_ref()
                .map(|autor| CommentAuthorResponse {
                    id: autor.id.clone(),
                    name: autor.name.clone(),
                    initials: autor.initials.clone(),
                    avatar_gradient: autor.avatar_gradient.clone(),
                    avatar_url: autor.avatar_url.clone(),
                }),
        }
    }
}

/// O que o PATCH de presença devolve.
#[derive(Debug, Clone, Serialize)]
pub struct PresenceResponse {
    /// Id da pessoa.
    pub id: String,
    /// Presença nova.
    pub status: &'static str,
}

/// O instante no formato do Nest.
fn iso8601(instante: time::OffsetDateTime) -> String {
    instante
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_default()
}
