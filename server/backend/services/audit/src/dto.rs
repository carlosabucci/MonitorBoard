//! Resposta das rotas de auditoria, com os nomes que o app já lê.

use monitorboard_domain::{AuditRecord, AuditSummary, AuditUser};
use monitorboard_http::pagination::Paginated;
use monitorboard_http::time::iso8601;
use serde::Serialize;

/// Quem fez, no recorte do `include` do Nest.
#[derive(Debug, Clone, Serialize)]
pub struct AuditUserResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// E-mail.
    pub email: String,
    /// Cargo.
    #[serde(rename = "roleName")]
    pub role_name: String,
}

/// Uma linha da trilha.
#[derive(Debug, Clone, Serialize)]
pub struct AuditResponse {
    /// Id.
    pub id: String,
    /// Quem fez.
    #[serde(rename = "userId")]
    pub user_id: Option<String>,
    /// Ação.
    pub action: String,
    /// Recurso.
    pub resource: Option<String>,
    /// Id do recurso.
    #[serde(rename = "resourceId")]
    pub resource_id: Option<String>,
    /// Valor anterior.
    #[serde(rename = "oldValue")]
    pub old_value: Option<serde_json::Value>,
    /// Valor novo.
    #[serde(rename = "newValue")]
    pub new_value: Option<serde_json::Value>,
    /// IP.
    #[serde(rename = "ipAddress")]
    pub ip_address: Option<String>,
    /// Agente.
    #[serde(rename = "userAgent")]
    pub user_agent: Option<String>,
    /// Contexto extra.
    pub metadata: Option<serde_json::Value>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Quem fez, quando a conta ainda existe.
    pub user: Option<AuditUserResponse>,
}

/// O resumo da semana.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct AuditSummaryResponse {
    /// Tudo que aconteceu na semana.
    #[serde(rename = "totalLastWeek")]
    pub total_last_week: i64,
    /// Logins.
    pub logins: i64,
    /// Mudanças de cargo.
    #[serde(rename = "roleChanges")]
    pub role_changes: i64,
    /// Ações sensíveis.
    #[serde(rename = "sensitiveActions")]
    pub sensitive_actions: i64,
}

impl From<&AuditRecord> for AuditResponse {
    fn from(linha: &AuditRecord) -> Self {
        Self {
            id: linha.id.clone(),
            user_id: linha.user_id.clone(),
            action: linha.action.clone(),
            resource: linha.resource.clone(),
            resource_id: linha.resource_id.clone(),
            old_value: linha.old_value.clone(),
            new_value: linha.new_value.clone(),
            ip_address: linha.ip_address.clone(),
            user_agent: linha.user_agent.clone(),
            metadata: linha.metadata.clone(),
            created_at: iso8601(linha.created_at),
            user: linha.user.as_ref().map(user_response),
        }
    }
}

impl From<AuditSummary> for AuditSummaryResponse {
    fn from(resumo: AuditSummary) -> Self {
        Self {
            total_last_week: resumo.total_last_week,
            logins: resumo.logins,
            role_changes: resumo.role_changes,
            sensitive_actions: resumo.sensitive_actions,
        }
    }
}

/// A página da trilha no formato do `buildPaginatedResult` do Nest.
pub type AuditPage = Paginated<AuditResponse>;

/// O autor no formato da resposta.
fn user_response(user: &AuditUser) -> AuditUserResponse {
    AuditUserResponse {
        id: user.id.clone(),
        name: user.name.clone(),
        email: user.email.clone(),
        role_name: user.role_name.clone(),
    }
}
