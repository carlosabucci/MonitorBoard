//! Auditoria: a trilha que o processo já grava, agora lida por HTTP.
//!
//! A tabela `AuditLog` é escrita pelo auth desde a `0002` (login, logout, remoção de
//! nota de RH); este módulo é a leitura paginada e o resumo dos últimos sete dias. O
//! recorte de quem pode ver é o `view:audit_logs`, aplicado na rota.

use std::future::Future;
use std::pin::Pin;

use serde_json::Value;
use time::OffsetDateTime;

/// Quem gerou a linha, no recorte do `include` do Nest.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuditUser {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Cargo.
    pub role_name: String,
}

/// Uma linha da trilha.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AuditRecord {
    /// Id.
    pub id: String,
    /// Quem fez.
    pub user_id: Option<String>,
    /// Ação, pelo nome do enum do Prisma.
    pub action: String,
    /// Recurso.
    pub resource: Option<String>,
    /// Id do recurso.
    pub resource_id: Option<String>,
    /// Valor anterior.
    pub old_value: Option<Value>,
    /// Valor novo.
    pub new_value: Option<Value>,
    /// IP.
    pub ip_address: Option<String>,
    /// Agente.
    pub user_agent: Option<String>,
    /// Contexto extra.
    pub metadata: Option<Value>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Quem fez, quando a conta ainda existe.
    pub user: Option<AuditUser>,
}

/// O filtro da lista.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AuditQuery {
    /// Só as linhas desta conta.
    pub user_id: Option<String>,
    /// Só as linhas desta ação.
    pub action: Option<String>,
}

/// O resumo dos últimos sete dias.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct AuditSummary {
    /// Tudo que aconteceu na semana.
    pub total_last_week: i64,
    /// Logins.
    pub logins: i64,
    /// Mudanças de cargo.
    pub role_changes: i64,
    /// Ações sensíveis: ver finanças, ver RH, remover conta, suspender conta.
    pub sensitive_actions: i64,
}

/// Falha ao ler a trilha.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum AuditStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
}

/// Uma página da trilha: as linhas e o total do filtro.
pub type AuditPage = (Vec<AuditRecord>, i64);

/// Port: auditoria. O adapter vive na borda.
pub trait AuditRepository: Send + Sync {
    /// As linhas do filtro, da mais recente para a mais antiga, com o total.
    fn list(
        &self,
        query: &AuditQuery,
        limit: i64,
        offset: i64,
    ) -> Pin<Box<dyn Future<Output = Result<AuditPage, AuditStoreError>> + Send + '_>>;

    /// O resumo desde `since`.
    fn summary(
        &self,
        since: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<AuditSummary, AuditStoreError>> + Send + '_>>;
}
