//! Feedback: o relato em si e a lista de quem pode vê-lo.
//!
//! O módulo tem duas metades. A primeira é o feedback: criar, listar, mudar status,
//! remover. A segunda é a lista de acesso: só o owner concede e revoga, e quem não
//! está na lista não vê nada. É a única lista de acesso do sistema além do RBAC.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Os status que o `FeedbackStatus` do Prisma aceita, na ordem da mensagem de erro.
pub const STATUS: [&str; 4] = ["open", "in_progress", "resolved", "closed"];

/// Os tipos que o `FeedbackType` do Prisma aceita.
pub const TYPES: [&str; 2] = ["bug_report", "suggestion"];

/// As prioridades que o schema aceita.
pub const PRIORITIES: [&str; 4] = ["low", "medium", "high", "critical"];

/// Um feedback, como a tabela guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Feedback {
    /// Identificador.
    pub id: String,
    /// Título curto.
    pub title: String,
    /// O relato.
    pub description: String,
    /// `type` no Prisma: `bug_report` ou `suggestion`.
    pub kind: String,
    /// `open`, `in_progress`, `resolved` ou `closed`.
    pub status: String,
    /// `low`, `medium`, `high` ou `critical`.
    pub priority: String,
    /// Quem escreveu.
    pub author_id: String,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
    /// Quando foi resolvido; `None` fora de `resolved`.
    pub resolved_at: Option<OffsetDateTime>,
}

/// Quem escreveu o feedback, como o `select` do Nest devolve.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeedbackAuthor {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
}

/// O feedback com quem escreveu, que é o que a lista e a criação devolvem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeedbackView {
    /// O feedback.
    pub feedback: Feedback,
    /// Quem escreveu.
    pub author: FeedbackAuthor,
}

/// Uma pessoa da lista de acesso, com o cargo: é o `select` da lista e dos elegíveis.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AccessUser {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Cargo, como o app mostra.
    pub role_name: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
}

/// A pessoa que recebeu acesso, sem o cargo: é o `select` da concessão.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GrantedUser {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
}

/// Uma linha da lista de acesso.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AccessEntry {
    /// Id da concessão.
    pub id: String,
    /// Quem recebeu.
    pub user_id: String,
    /// Quem concedeu.
    pub granted_by: String,
    /// Quando.
    pub granted_at: OffsetDateTime,
    /// A pessoa, com o cargo.
    pub user: AccessUser,
}

/// A concessão recém-criada, com a pessoa sem o cargo.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GrantedEntry {
    /// Id da concessão.
    pub id: String,
    /// Quem recebeu.
    pub user_id: String,
    /// Quem concedeu.
    pub granted_by: String,
    /// Quando.
    pub granted_at: OffsetDateTime,
    /// A pessoa.
    pub user: GrantedUser,
}

/// Um usuário elegível a receber acesso, com a marca de quem já tem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EligibleUser {
    /// A pessoa, com o cargo.
    pub user: AccessUser,
    /// Se já está na lista.
    pub has_access: bool,
}

/// O feedback a criar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewFeedback {
    /// Título curto.
    pub title: String,
    /// O relato.
    pub description: String,
    /// `bug_report` ou `suggestion`.
    pub kind: String,
    /// Prioridade.
    pub priority: String,
    /// Quem escreveu.
    pub author_id: String,
}

/// Falha ao ler ou gravar feedback.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FeedbackStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// Uma coluna voltou com valor que o domínio não conhece: o schema divergiu.
    #[error("valor inesperado em {column}: {value}")]
    Corrupt {
        /// Coluna que voltou com o valor desconhecido.
        column: &'static str,
        /// O valor que voltou.
        value: String,
    },
    /// A linha que a escrita precisava não está mais lá.
    #[error("registro nao encontrado")]
    NotFound,
}

/// O que o módulo precisa do banco.
pub trait FeedbackRepository: Send + Sync {
    /// Se a pessoa está na lista de acesso.
    fn has_access(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, FeedbackStoreError>> + Send + '_>>;

    /// A lista de acesso inteira, da concessão mais antiga para a mais nova.
    fn access_list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<AccessEntry>, FeedbackStoreError>> + Send + '_>>;

    /// Os usuários ativos, com a marca de quem já tem acesso, por nome.
    fn eligible_users(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<EligibleUser>, FeedbackStoreError>> + Send + '_>>;

    /// Se a conta existe.
    fn user_exists(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<bool, FeedbackStoreError>> + Send + '_>>;

    /// A concessão de uma pessoa, quando existe.
    fn find_access(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<AccessEntry>, FeedbackStoreError>> + Send + '_>>;

    /// Concede o acesso.
    fn grant(
        &self,
        user_id: &str,
        granted_by: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<GrantedEntry, FeedbackStoreError>> + Send + '_>>;

    /// Revoga o acesso.
    fn revoke(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), FeedbackStoreError>> + Send + '_>>;

    /// Todos os feedbacks, do mais novo para o mais antigo, com quem escreveu.
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<FeedbackView>, FeedbackStoreError>> + Send + '_>>;

    /// Um feedback pelo id, sem quem escreveu.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Feedback>, FeedbackStoreError>> + Send + '_>>;

    /// Cria o feedback e devolve com quem escreveu.
    fn create(
        &self,
        novo: NewFeedback,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<FeedbackView, FeedbackStoreError>> + Send + '_>>;

    /// Troca o status e acerta o `resolvedAt`.
    fn update_status(
        &self,
        id: &str,
        status: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Feedback, FeedbackStoreError>> + Send + '_>>;

    /// Apaga o feedback.
    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), FeedbackStoreError>> + Send + '_>>;
}
