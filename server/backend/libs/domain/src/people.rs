//! Pessoas: a listagem, a fila de aprovação, o perfil e as ações administrativas.
//!
//! É o `UsersService` do Nest em tipos. A leitura devolve [`Person`], que é só o que
//! a tela usa: `passwordHash` não existe no tipo, então não há como vazar por
//! serialização. A escrita é por comando ([`PersonChange`], [`RoleChange`]), para a
//! regra não depender do corpo cru do cliente.

use std::future::Future;
use std::pin::Pin;

use serde_json::Value;
use time::OffsetDateTime;

use crate::role::RoleName;

/// Uma pessoa como a listagem e o perfil a mostram.
#[derive(Debug, Clone, PartialEq)]
pub struct Person {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Departamento.
    pub dept: String,
    /// Cargo.
    pub role: RoleName,
    /// Presença: `online`, `offline`, `away`.
    pub status: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Foto, quando há.
    pub avatar_url: Option<String>,
    /// Estado da conta: `active`, `suspended`, `deleted`.
    pub account_status: String,
    /// Quando entrou.
    pub created_at: Option<OffsetDateTime>,
    /// Último login.
    pub last_login_at: Option<OffsetDateTime>,
    /// Segundo fator ligado; só o perfil por id traz.
    pub two_factor_enabled: bool,
}

/// O que a listagem pediu.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PeopleQuery {
    /// Página, já presa no mínimo 1.
    pub page: i64,
    /// Linhas por página, já presa no teto.
    pub limit: i64,
    /// Busca livre em nome, e-mail e departamento.
    pub search: Option<String>,
}

/// Uma página de pessoas com o total que casa com o filtro.
#[derive(Debug, Clone, PartialEq)]
pub struct PeoplePage {
    /// As linhas da página.
    pub people: Vec<Person>,
    /// Quantas casam com o filtro, em todas as páginas.
    pub total: i64,
}

/// O que o `PATCH /users/:id` pode mudar.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PersonChange {
    /// Nome novo.
    pub name: Option<String>,
    /// Departamento novo.
    pub dept: Option<String>,
    /// Gradiente novo.
    pub avatar_gradient: Option<String>,
    /// Foto nova: `Some(None)` limpa, `None` não mexe.
    pub avatar_url: Option<Option<String>>,
    /// Iniciais recalculadas quando o nome muda.
    pub initials: Option<String>,
}

impl PersonChange {
    /// Se o comando não muda nada.
    #[must_use]
    pub const fn is_empty(&self) -> bool {
        self.name.is_none()
            && self.dept.is_none()
            && self.avatar_gradient.is_none()
            && self.avatar_url.is_none()
            && self.initials.is_none()
    }
}

/// O que a auditoria guarda da ação administrativa.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PeopleAudit {
    /// Quem fez.
    pub actor_id: String,
    /// Ação, como o enum `AuditAction` do Prisma escreve.
    pub action: &'static str,
    /// Alvo.
    pub target_id: String,
    /// IP de quem chamou.
    pub ip: Option<String>,
    /// Valor anterior, quando a ação troca algo.
    pub old_value: Option<Value>,
    /// Valor novo, quando a ação troca algo.
    pub new_value: Option<Value>,
    /// Detalhe livre.
    pub metadata: Option<Value>,
}

/// Falha ao ler ou gravar pessoas.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PeopleStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// A linha não existe (ou já foi removida).
    #[error("usuário não encontrado")]
    NotFound,
}

/// Port: pessoas. O adapter vive na borda.
pub trait PeopleRepository: Send + Sync {
    /// Uma página, com o total do filtro.
    fn list(
        &self,
        query: PeopleQuery,
    ) -> Pin<Box<dyn Future<Output = Result<PeoplePage, PeopleStoreError>> + Send + '_>>;

    /// Quem está com cargo `pending`, esperando aprovação.
    fn pending(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Person>, PeopleStoreError>> + Send + '_>>;

    /// Uma pessoa pelo id, ou `None` quando não existe ou foi removida.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Person>, PeopleStoreError>> + Send + '_>>;

    /// Aplica o que o comando pediu e devolve a linha nova.
    fn update(
        &self,
        id: &str,
        change: PersonChange,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>>;

    /// Troca o cargo e devolve a linha nova.
    fn assign_role(
        &self,
        id: &str,
        role: RoleName,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>>;

    /// Suspende a conta, derrubando a sessão aberta.
    fn suspend(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>>;

    /// Reativa a conta.
    fn restore(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Person, PeopleStoreError>> + Send + '_>>;

    /// Marca a conta como removida, guardando a linha.
    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), PeopleStoreError>> + Send + '_>>;

    /// Quantos owners ativos existem, fora este id.
    fn other_active_owners(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<i64, PeopleStoreError>> + Send + '_>>;

    /// As preferências gravadas, ou `None` quando a conta não existe.
    fn preferences(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Value>, PeopleStoreError>> + Send + '_>>;

    /// Grava as preferências e devolve o que ficou gravado.
    fn set_preferences(
        &self,
        id: &str,
        preferences: Value,
    ) -> Pin<Box<dyn Future<Output = Result<Value, PeopleStoreError>> + Send + '_>>;

    /// Mescla as preferências com o que já está gravado, numa instrução só, e devolve o
    /// que ficou gravado. `None` quando nenhuma linha foi tocada: a conta não existe ou o
    /// resultado passaria do teto de bytes.
    fn merge_preferences(
        &self,
        id: &str,
        patch: Value,
        max_bytes: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Value>, PeopleStoreError>> + Send + '_>>;

    /// Grava a linha de auditoria da ação administrativa.
    fn audit(
        &self,
        entry: PeopleAudit,
    ) -> Pin<Box<dyn Future<Output = Result<(), PeopleStoreError>> + Send + '_>>;

    /// Grava o aviso que a pessoa afetada vê no app.
    fn notify(
        &self,
        user_id: &str,
        title: &str,
        body: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), PeopleStoreError>> + Send + '_>>;
}
