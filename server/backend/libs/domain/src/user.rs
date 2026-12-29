//! Conta e o que a autenticação precisa ler e gravar dela.
//!
//! Sem I/O: a porta [`UserRepository`] é declarada aqui e o adapter Postgres
//! mora no crate `monitorboard-storage`. Os campos são os que as rotas de sessão
//! e de conta própria usam hoje no Nest.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

use crate::role::{AccountStatus, RoleName};

/// A conta como as rotas a devolvem.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct User {
    /// Identificador.
    pub id: String,
    /// E-mail, único no banco.
    pub email: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Departamento, como o app mostra no perfil.
    pub dept: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Foto do avatar, quando existe.
    pub avatar_url: Option<String>,
    /// Cargo.
    pub role: RoleName,
    /// Estado da conta.
    pub account_status: AccountStatus,
    /// Quando foi removida; `None` enquanto está de pé.
    pub deleted_at: Option<OffsetDateTime>,
}

impl User {
    /// Conta removida não entra mais no sistema.
    #[must_use]
    pub fn is_deleted(&self) -> bool {
        self.deleted_at.is_some()
    }
}

/// A conta com o que só a autenticação lê: hash da senha e o refresh atual.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Account {
    /// Os dados públicos.
    pub user: User,
    /// Hash da senha, como está no banco.
    pub password_hash: String,
    /// Refresh token corrente, se houver sessão aberta.
    pub refresh_token: Option<String>,
    /// Validade do refresh corrente.
    pub refresh_token_exp: Option<OffsetDateTime>,
    /// Tentativas de login seguidas que falharam.
    pub failed_login_count: i32,
    /// Até quando o bloqueio por tentativas vale.
    pub failed_login_reset_at: Option<OffsetDateTime>,
    /// Se a conta exige o segundo fator.
    pub two_factor_enabled: bool,
    /// Segredo TOTP, em base32, enquanto o 2FA está configurado.
    pub two_factor_secret: Option<String>,
    /// IP do último login, para o aviso de acesso de um lugar novo.
    pub last_login_ip: Option<String>,
}

/// O perfil que o app mostra em `GET /auth/me`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UserProfile {
    /// Identificador.
    pub id: String,
    /// E-mail.
    pub email: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Departamento.
    pub dept: String,
    /// Cargo.
    pub role: RoleName,
    /// Presença: `online`, `away` ou `offline`.
    pub status: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Foto do avatar.
    pub avatar_url: Option<String>,
    /// Se a conta exige segundo fator.
    pub two_factor_enabled: bool,
    /// Se o e-mail foi confirmado.
    pub email_verified: bool,
    /// Último login.
    pub last_login_at: Option<OffsetDateTime>,
    /// Quando a conta foi criada.
    pub created_at: Option<OffsetDateTime>,
}

/// Um convite de registro, como o `InviteCode` do Prisma.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Invite {
    /// Código, no formato `ABCD-1234`.
    pub code: String,
    /// Quando expira.
    pub expires_at: Option<OffsetDateTime>,
    /// Quando foi usado.
    pub used_at: Option<OffsetDateTime>,
    /// Quando foi revogado.
    pub revoked_at: Option<OffsetDateTime>,
}

impl Invite {
    /// Se ainda dá para usar: existe, não foi usado, não foi revogado e não venceu.
    #[must_use]
    pub fn is_usable(&self, now: OffsetDateTime) -> bool {
        self.used_at.is_none()
            && self.revoked_at.is_none()
            && self.expires_at.is_none_or(|expira| now < expira)
    }
}

/// A conta que o registro cria.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewUser {
    /// Identificador novo.
    pub id: String,
    /// E-mail confirmado.
    pub email: String,
    /// Hash da senha já calculado.
    pub password_hash: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
}

/// A sessão aberta, como `GET /auth/sessions` a mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CurrentSession {
    /// IP do último login; `None` quando o banco nunca viu.
    pub ip_address: Option<String>,
    /// Quando o último login aconteceu.
    pub last_seen_at: Option<OffsetDateTime>,
    /// Quando o refresh gravado vence.
    pub expires_at: Option<OffsetDateTime>,
    /// Se a sessão ainda vale.
    pub is_active: bool,
}

/// Uma linha do histórico de logins.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LoginHistoryEntry {
    /// Id da linha de auditoria.
    pub id: String,
    /// IP de quem tentou.
    pub ip_address: Option<String>,
    /// Agente do cliente.
    pub user_agent: Option<String>,
    /// Quando aconteceu.
    pub created_at: Option<OffsetDateTime>,
    /// Se a tentativa falhou.
    pub failed: bool,
}

/// Uma linha de auditoria que a sessão grava.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuditEntry {
    /// Quem fez; `None` quando o e-mail nem existia.
    pub user_id: Option<String>,
    /// Ação, como o enum `AuditAction` do Prisma escreve.
    pub action: &'static str,
    /// Recurso tocado.
    pub resource: &'static str,
    /// Id do recurso, quando há.
    pub resource_id: Option<String>,
    /// IP de quem chamou.
    pub ip: Option<String>,
    /// Detalhe livre, gravado em `metadata`.
    pub metadata: Option<serde_json::Value>,
}

/// Falha ao ler ou gravar contas.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum UserStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// Uma coluna voltou com valor que o domínio não conhece: o schema divergiu.
    #[error("valor inesperado em {column}: {value}")]
    Corrupt {
        /// Coluna que voltou com o valor desconhecido.
        column: &'static str,
        /// Valor lido.
        value: String,
    },
}

/// O que a leitura de sessões devolve: a sessão aberta e o histórico de logins.
pub type Sessions = (CurrentSession, Vec<LoginHistoryEntry>);

/// Futuro da leitura de sessões.
pub type SessionsFuture<'a> =
    Pin<Box<dyn Future<Output = Result<Option<Sessions>, UserStoreError>> + Send + 'a>>;

/// Porta: leitura e escrita das contas, do jeito que a sessão precisa.
pub trait UserRepository: Send + Sync {
    /// Conta pelo e-mail, removida ou não: o login precisa achar a removida para recusar.
    fn find_by_email(
        &self,
        email: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Account>, UserStoreError>> + Send + '_>>;

    /// Conta pelo id, removida ou não: o token traz o id e a rota revalida o resto.
    fn find_by_id(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Account>, UserStoreError>> + Send + '_>>;

    /// Grava o refresh corrente e a validade dele.
    fn store_refresh_token(
        &self,
        user_id: &str,
        token: &str,
        expires_at: Option<OffsetDateTime>,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Zera o refresh: é o logout e o efeito de qualquer troca de credencial.
    fn clear_refresh_token(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Quantos `owner` ativos e de pé existem hoje.
    fn count_active_owners(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<i64, UserStoreError>> + Send + '_>>;

    /// Sessão aberta e os últimos 20 logins, ou `None` quando a conta não existe.
    fn find_sessions(&self, user_id: &str) -> SessionsFuture<'_>;

    /// O convite pelo código, ou `None` quando não existe.
    fn find_invite(
        &self,
        code: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Invite>, UserStoreError>> + Send + '_>>;

    /// Marca o convite como usado pela conta criada.
    fn consume_invite(
        &self,
        code: &str,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Cria a conta do registro, já com o e-mail confirmado.
    fn create_user(
        &self,
        draft: NewUser,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Grava o segredo TOTP e o estado do segundo fator.
    fn set_two_factor(
        &self,
        user_id: &str,
        secret: Option<&str>,
        enabled: bool,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// O perfil que `GET /auth/me` devolve, ou `None` quando a conta não existe.
    fn find_profile(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<UserProfile>, UserStoreError>> + Send + '_>>;

    /// Troca o hash da senha e derruba a sessão aberta.
    fn set_password(
        &self,
        user_id: &str,
        password_hash: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Login que deu certo: grava o hash do refresh, a validade, o último login e o IP.
    /// Grava o login e devolve o IP que estava na conta antes desta gravação.
    ///
    /// O retorno é o que decide o aviso de acesso novo: quem chega primeiro troca o
    /// IP e recebe o valor antigo, então dois logins simultâneos do mesmo IP novo não
    /// avisam duas vezes.
    fn record_login(
        &self,
        user_id: &str,
        refresh_hash: &str,
        refresh_expires_at: OffsetDateTime,
        ip: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<Option<String>, UserStoreError>> + Send + '_>>;

    /// Login que falhou: soma a tentativa, arma o bloqueio e guarda o último IP.
    fn record_failed_login(
        &self,
        user_id: &str,
        now: OffsetDateTime,
        ip: Option<&str>,
        lockout_minutes: i64,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Zera as tentativas depois de um login bom.
    fn reset_failed_attempts(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Logout: zera o refresh e marca a conta offline.
    fn end_session(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Grava uma linha de auditoria.
    fn audit(
        &self,
        entry: AuditEntry,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;

    /// Autoexclusão: soft delete da própria conta, zera o refresh e registra o audit.
    ///
    /// Uma transação só: conta marcada e registro de auditoria entram juntos, como
    /// o `softDelete` do Nest faz em duas escritas seguidas.
    fn delete_own_account(
        &self,
        user_id: &str,
        now: OffsetDateTime,
        ip: Option<&str>,
    ) -> Pin<Box<dyn Future<Output = Result<(), UserStoreError>> + Send + '_>>;
}
