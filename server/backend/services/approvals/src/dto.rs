//! O que as rotas da fila devolvem.

use monitorboard_domain::{Approval, Requester};
use serde::Serialize;

/// Quem pediu.
#[derive(Debug, Clone, Serialize)]
pub struct RequesterResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
}

/// Um pedido da fila.
#[derive(Debug, Clone, Serialize)]
pub struct ApprovalResponse {
    /// Id.
    pub id: String,
    /// Tipo do pedido.
    pub kind: &'static str,
    /// Id do registro na tabela da feature.
    #[serde(rename = "subjectId")]
    pub subject_id: String,
    /// Estado.
    pub decision: &'static str,
    /// Motivo, quando houve recusa.
    pub reason: Option<String>,
    /// Quando foi decidido.
    #[serde(rename = "decidedAt")]
    pub decided_at: Option<String>,
    /// Quando foi pedido.
    #[serde(rename = "createdAt")]
    pub created_at: String,
    /// Quem pediu.
    pub requester: Option<RequesterResponse>,
}

impl From<&Approval> for ApprovalResponse {
    fn from(pedido: &Approval) -> Self {
        Self {
            id: pedido.id.clone(),
            kind: pedido.kind.as_str(),
            subject_id: pedido.subject_id.clone(),
            decision: pedido.decision.as_str(),
            reason: pedido.reason.clone(),
            decided_at: pedido.decided_at.map(iso8601),
            created_at: iso8601(pedido.created_at),
            requester: pedido
                .requester
                .as_ref()
                .map(|quem: &Requester| RequesterResponse {
                    id: quem.id.clone(),
                    name: quem.name.clone(),
                    initials: quem.initials.clone(),
                }),
        }
    }
}

/// A lista da fila.
#[derive(Debug, Clone, Serialize)]
pub struct ApprovalListResponse {
    /// Os pedidos.
    pub items: Vec<ApprovalResponse>,
}

/// O instante no formato do Nest.
fn iso8601(instante: time::OffsetDateTime) -> String {
    instante
        .format(&time::format_description::well_known::Rfc3339)
        .unwrap_or_default()
}
