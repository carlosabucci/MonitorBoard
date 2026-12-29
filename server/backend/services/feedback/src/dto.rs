//! Resposta das rotas de feedback, com os nomes que o app já lê.
//!
//! A ordem dos campos é a do Prisma: escalares primeiro, relação depois. O contrato
//! compara a ordem das chaves, então a ordem declarada aqui é parte do contrato.

use monitorboard_domain::{
    AccessEntry, AccessUser, EligibleUser, Feedback, FeedbackAuthor, FeedbackView, GrantedEntry,
    GrantedUser,
};
use monitorboard_http::time::iso8601;
use serde::Serialize;

/// Se quem chamou vê o módulo.
#[derive(Debug, Clone, Serialize)]
pub struct CheckResponse {
    /// Se vê.
    #[serde(rename = "hasAccess")]
    pub has_access: bool,
    /// Se é o owner.
    #[serde(rename = "isOwner")]
    pub is_owner: bool,
}

/// Uma pessoa da lista de acesso, com o cargo.
#[derive(Debug, Clone, Serialize)]
pub struct AccessUserResponse {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Cargo.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

impl From<&AccessUser> for AccessUserResponse {
    fn from(user: &AccessUser) -> Self {
        Self {
            id: user.id.clone(),
            name: user.name.clone(),
            email: user.email.clone(),
            initials: user.initials.clone(),
            role_name: user.role_name.clone(),
            avatar_gradient: user.avatar_gradient.clone(),
        }
    }
}

/// A pessoa que recebeu acesso, sem o cargo: é o `select` da concessão.
#[derive(Debug, Clone, Serialize)]
pub struct GrantedUserResponse {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

impl From<&GrantedUser> for GrantedUserResponse {
    fn from(user: &GrantedUser) -> Self {
        Self {
            id: user.id.clone(),
            name: user.name.clone(),
            email: user.email.clone(),
            initials: user.initials.clone(),
            avatar_gradient: user.avatar_gradient.clone(),
        }
    }
}

/// Uma linha da lista de acesso.
#[derive(Debug, Clone, Serialize)]
pub struct AccessEntryResponse {
    /// Id da concessão.
    pub id: String,
    /// Quem recebeu.
    #[serde(rename = "userId")]
    pub user_id: String,
    /// Quem concedeu.
    #[serde(rename = "grantedBy")]
    pub granted_by: String,
    /// Quando.
    #[serde(rename = "grantedAt")]
    pub granted_at: String,
    /// A pessoa.
    pub user: AccessUserResponse,
}

impl From<&AccessEntry> for AccessEntryResponse {
    fn from(entry: &AccessEntry) -> Self {
        Self {
            id: entry.id.clone(),
            user_id: entry.user_id.clone(),
            granted_by: entry.granted_by.clone(),
            granted_at: iso8601(entry.granted_at),
            user: AccessUserResponse::from(&entry.user),
        }
    }
}

/// A concessão recém-criada.
#[derive(Debug, Clone, Serialize)]
pub struct GrantedEntryResponse {
    /// Id da concessão.
    pub id: String,
    /// Quem recebeu.
    #[serde(rename = "userId")]
    pub user_id: String,
    /// Quem concedeu.
    #[serde(rename = "grantedBy")]
    pub granted_by: String,
    /// Quando.
    #[serde(rename = "grantedAt")]
    pub granted_at: String,
    /// A pessoa.
    pub user: GrantedUserResponse,
}

impl From<&GrantedEntry> for GrantedEntryResponse {
    fn from(entry: &GrantedEntry) -> Self {
        Self {
            id: entry.id.clone(),
            user_id: entry.user_id.clone(),
            granted_by: entry.granted_by.clone(),
            granted_at: iso8601(entry.granted_at),
            user: GrantedUserResponse::from(&entry.user),
        }
    }
}

/// Um usuário elegível a receber acesso.
#[derive(Debug, Clone, Serialize)]
pub struct EligibleUserResponse {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Cargo.
    #[serde(rename = "roleName")]
    pub role_name: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
    /// Se já está na lista.
    #[serde(rename = "hasAccess")]
    pub has_access: bool,
}

impl From<&EligibleUser> for EligibleUserResponse {
    fn from(elegivel: &EligibleUser) -> Self {
        Self {
            id: elegivel.user.id.clone(),
            name: elegivel.user.name.clone(),
            email: elegivel.user.email.clone(),
            initials: elegivel.user.initials.clone(),
            role_name: elegivel.user.role_name.clone(),
            avatar_gradient: elegivel.user.avatar_gradient.clone(),
            has_access: elegivel.has_access,
        }
    }
}

/// Quem escreveu o feedback.
#[derive(Debug, Clone, Serialize)]
pub struct FeedbackAuthorResponse {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

impl From<&FeedbackAuthor> for FeedbackAuthorResponse {
    fn from(author: &FeedbackAuthor) -> Self {
        Self {
            id: author.id.clone(),
            name: author.name.clone(),
            initials: author.initials.clone(),
            avatar_gradient: author.avatar_gradient.clone(),
        }
    }
}

/// O feedback com quem escreveu: a lista e a criação devolvem assim.
#[derive(Debug, Clone, Serialize)]
pub struct FeedbackResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// O relato.
    pub description: String,
    /// `bug_report` ou `suggestion`.
    pub r#type: String,
    /// Status.
    pub status: String,
    /// Prioridade.
    pub priority: String,
    /// Quem escreveu.
    #[serde(rename = "authorId")]
    pub author_id: String,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
    /// Quando foi resolvido.
    #[serde(rename = "resolvedAt")]
    pub resolved_at: Option<String>,
    /// Quem escreveu, por extenso.
    pub author: FeedbackAuthorResponse,
}

impl From<&FeedbackView> for FeedbackResponse {
    fn from(view: &FeedbackView) -> Self {
        Self {
            id: view.feedback.id.clone(),
            title: view.feedback.title.clone(),
            description: view.feedback.description.clone(),
            r#type: view.feedback.kind.clone(),
            status: view.feedback.status.clone(),
            priority: view.feedback.priority.clone(),
            author_id: view.feedback.author_id.clone(),
            created_at: iso8601(view.feedback.created_at),
            updated_at: iso8601(view.feedback.updated_at),
            resolved_at: view.feedback.resolved_at.map(iso8601),
            author: FeedbackAuthorResponse::from(&view.author),
        }
    }
}

/// O feedback sem quem escreveu: o `PATCH` de status devolve assim.
#[derive(Debug, Clone, Serialize)]
pub struct FeedbackDetailResponse {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// O relato.
    pub description: String,
    /// `bug_report` ou `suggestion`.
    pub r#type: String,
    /// Status.
    pub status: String,
    /// Prioridade.
    pub priority: String,
    /// Quem escreveu.
    #[serde(rename = "authorId")]
    pub author_id: String,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: String,
    /// Quando foi resolvido.
    #[serde(rename = "resolvedAt")]
    pub resolved_at: Option<String>,
}

impl From<&Feedback> for FeedbackDetailResponse {
    fn from(feedback: &Feedback) -> Self {
        Self {
            id: feedback.id.clone(),
            title: feedback.title.clone(),
            description: feedback.description.clone(),
            r#type: feedback.kind.clone(),
            status: feedback.status.clone(),
            priority: feedback.priority.clone(),
            author_id: feedback.author_id.clone(),
            created_at: iso8601(feedback.created_at),
            updated_at: iso8601(feedback.updated_at),
            resolved_at: feedback.resolved_at.map(iso8601),
        }
    }
}
