//! Time: os membros com presença e cargo, e os comentários da página da pessoa.
//!
//! A página do time mostra a mesma pessoa que o RH enxerga, sem dado de RH: nome,
//! área, cargo, presença, e-mail e desde quando está na empresa. O cargo vira
//! rótulo e cor pela tabela do `ROLE_META` do Nest, que é a mesma de `RoleName`:
//! um cargo fora da lista cai no texto cru e na cor padrão, como lá.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Presença da pessoa, no enum `UserStatus` do Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Presence {
    /// Na frente do app.
    Online,
    /// Ausente.
    Away,
    /// Fora.
    Offline,
}

impl Presence {
    /// Os três estados, na ordem do enum.
    pub const ALL: [Self; 3] = [Self::Online, Self::Away, Self::Offline];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Online => "online",
            Self::Away => "away",
            Self::Offline => "offline",
        }
    }

    /// O estado a partir do texto do banco (ou do corpo do PATCH).
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|estado| estado.as_str() == raw)
    }
}

/// Um membro do time, no recorte que a página mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TeamMember {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Área.
    pub dept: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Foto, quando a pessoa subiu uma.
    pub avatar_url: Option<String>,
    /// Presença.
    pub status: Presence,
    /// Cargo, no texto do banco.
    pub role_name: String,
    /// Último login, que a página usa como "visto por último".
    pub last_login_at: Option<OffsetDateTime>,
    /// E-mail de contato.
    pub email: String,
    /// Desde quando está na empresa.
    pub created_at: OffsetDateTime,
}

/// Os contadores do topo da página do time.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TeamStats {
    /// Contas ativas.
    pub total: i64,
    /// Quantas online.
    pub online: i64,
    /// Quantas ausentes.
    pub away: i64,
    /// Quantas offline.
    pub offline: i64,
    /// Convidadas que ainda não têm cargo.
    pub pending: i64,
}

/// Quem escreveu um comentário.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommentAuthor {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Foto, quando existe.
    pub avatar_url: Option<String>,
}

/// Um comentário da página da pessoa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PersonComment {
    /// Id.
    pub id: String,
    /// Texto, já sem espaços nas pontas.
    pub body: String,
    /// Quando foi escrito.
    pub created_at: OffsetDateTime,
    /// Quem escreveu, quando a conta ainda existe.
    pub author: Option<CommentAuthor>,
}

/// O que o comentário novo pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewPersonComment {
    /// De quem é a página.
    pub subject_id: String,
    /// Quem escreveu.
    pub author_id: String,
    /// Texto.
    pub body: String,
}

/// Falha do store do time.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum TeamStoreError {
    /// A pessoa não existe (ou foi apagada).
    #[error("Pessoa não encontrada")]
    NotFound,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
}

/// O que o serviço do time precisa do banco.
pub trait TeamRepository: Send + Sync {
    /// Os membros ativos, em ordem de nome.
    fn members(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<TeamMember>, TeamStoreError>> + Send + '_>>;

    /// Os contadores da página.
    fn stats(&self)
    -> Pin<Box<dyn Future<Output = Result<TeamStats, TeamStoreError>> + Send + '_>>;

    /// Se a pessoa existe e não foi apagada.
    fn person_exists(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, TeamStoreError>> + Send + '_>>;

    /// Os comentários da pessoa, do mais recente para o mais antigo.
    fn comments(
        &self,
        subject_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PersonComment>, TeamStoreError>> + Send + '_>>;

    /// Grava um comentário e devolve o que ficou gravado.
    fn create_comment(
        &self,
        novo: NewPersonComment,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<PersonComment, TeamStoreError>> + Send + '_>>;

    /// Grava a presença da pessoa.
    fn set_status(
        &self,
        id: &str,
        status: Presence,
    ) -> Pin<Box<dyn Future<Output = Result<(), TeamStoreError>> + Send + '_>>;
}
