//! As regras da fila: quem decide, o que é decisão repetida e o que é conflito.

use std::sync::Arc;

use monitorboard_domain::{
    Approval, ApprovalKind, ApprovalQuery, ApprovalRepository, ApprovalStoreError, Decision,
    NewApproval,
};
use serde_json::Value;
use time::OffsetDateTime;

/// Quantos pedidos a fila devolve de uma vez.
pub const LIMITE: i64 = 100;

/// Falha do módulo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ApprovalError {
    /// Pedido que não existe.
    #[error("{0}")]
    NotFound(&'static str),
    /// Pedido já decidido de outro jeito.
    #[error("{0}")]
    Conflict(&'static str),
    /// Quem chamou decide o próprio pedido.
    #[error("{0}")]
    Forbidden(&'static str),
    /// Corpo fora da regra.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<ApprovalStoreError> for ApprovalError {
    fn from(erro: ApprovalStoreError) -> Self {
        match erro {
            ApprovalStoreError::NotFound => Self::NotFound("Pedido não encontrado"),
            ApprovalStoreError::Conflict => Self::Conflict("Pedido já decidido"),
            ApprovalStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras da fila.
#[derive(Clone)]
pub struct ApprovalService {
    approvals: Arc<dyn ApprovalRepository>,
}

impl ApprovalService {
    /// Junta o repositório da fila.
    #[must_use]
    pub fn new(approvals: Arc<dyn ApprovalRepository>) -> Self {
        Self { approvals }
    }

    /// Os pedidos do filtro, do mais recente para o mais antigo.
    ///
    /// `mine` filtra pelos pedidos de quem chamou: a tela "meus pedidos" não precisa
    /// de permissão nenhuma, e a fila de decisão é outra consulta.
    ///
    /// # Errors
    ///
    /// Returns [`ApprovalError::Invalid`] quando o filtro traz valor fora da lista e
    /// [`ApprovalError::Store`] quando o banco não responde.
    pub async fn list(
        &self,
        filtro: &[(String, String)],
        caller_id: &str,
    ) -> Result<Vec<Approval>, ApprovalError> {
        let mut query = ApprovalQuery {
            limit: LIMITE,
            ..ApprovalQuery::default()
        };

        for (chave, valor) in filtro {
            if valor.is_empty() {
                continue;
            }

            match chave.as_str() {
                "kind" => {
                    query.kind = Some(
                        ApprovalKind::from_db(valor)
                            .ok_or(ApprovalError::Invalid("tipo de pedido inválido"))?,
                    );
                }
                "status" => {
                    query.decision = Some(
                        Decision::from_db(valor)
                            .ok_or(ApprovalError::Invalid("estado de pedido inválido"))?,
                    );
                }
                "mine" if valor == "true" => query.requested_by = Some(caller_id.to_owned()),
                _outra => {}
            }
        }

        Ok(self.approvals.list(&query).await?)
    }

    /// Abre um pedido pendente para a feature dona.
    ///
    /// Não há rota para isto: quem abre é a feature (férias, despesa, compra) no
    /// mesmo instante em que grava o próprio registro. A fila não conhece a regra de
    /// negócio de cada uma — ela guarda o pedido, a decisão e quem decidiu.
    ///
    /// # Errors
    ///
    /// Returns [`ApprovalError::Invalid`] quando falta o registro de origem ou quem
    /// pede, e [`ApprovalError::Store`] quando o banco não responde.
    pub async fn open(
        &self,
        kind: ApprovalKind,
        subject_id: &str,
        requested_by_id: &str,
        now: OffsetDateTime,
    ) -> Result<Approval, ApprovalError> {
        if subject_id.trim().is_empty() {
            return Err(ApprovalError::Invalid("pedido sem registro de origem"));
        }

        if requested_by_id.trim().is_empty() {
            return Err(ApprovalError::Invalid("pedido sem quem pede"));
        }

        Ok(self
            .approvals
            .create(
                NewApproval {
                    kind,
                    subject_id: subject_id.to_owned(),
                    requested_by_id: requested_by_id.to_owned(),
                },
                now,
            )
            .await?)
    }

    /// Decide um pedido.
    ///
    /// Regras, todas aqui: ninguém decide o próprio pedido; recusa exige motivo; a
    /// mesma decisão repetida é `200` sem efeito novo (idempotência) e uma decisão
    /// diferente de uma já tomada é `409`.
    ///
    /// # Errors
    ///
    /// Returns [`ApprovalError::Forbidden`] no próprio pedido,
    /// [`ApprovalError::Invalid`] na recusa sem motivo ou no corpo fora da regra,
    /// [`ApprovalError::NotFound`] no pedido que não existe,
    /// [`ApprovalError::Conflict`] na decisão diferente e [`ApprovalError::Store`]
    /// quando o banco não responde.
    pub async fn decide(
        &self,
        id: &str,
        caller_id: &str,
        corpo: &Value,
        now: OffsetDateTime,
    ) -> Result<Approval, ApprovalError> {
        let (decision, reason) = decisao(corpo)?;

        let pedido = self.approvals.find(id).await?;

        if pedido.requested_by_id == caller_id {
            return Err(ApprovalError::Forbidden("Ninguém decide o próprio pedido"));
        }

        // Decisão repetida não duplica efeito nem trilha: devolve o pedido como está.
        if pedido.decision == decision {
            return Ok(pedido);
        }

        if pedido.decision != Decision::Pendente {
            return Err(ApprovalError::Conflict("Pedido já decidido"));
        }

        Ok(self
            .approvals
            .decide(id, caller_id, decision, reason, now)
            .await?)
    }
}

/// A decisão do corpo: só aprovar ou recusar, e recusa com motivo.
///
/// # Errors
///
/// Returns [`ApprovalError::Invalid`] com o motivo da recusa.
pub fn decisao(corpo: &Value) -> Result<(Decision, Option<String>), ApprovalError> {
    let objeto = corpo
        .as_object()
        .ok_or(ApprovalError::Invalid("Corpo invalido"))?;

    let bruta = objeto
        .get("decision")
        .and_then(Value::as_str)
        .ok_or(ApprovalError::Invalid("decision obrigatória"))?;

    let decision = match bruta {
        "aprovado" => Decision::Aprovado,
        "recusado" => Decision::Recusado,
        _outra => return Err(ApprovalError::Invalid("decisão fora da lista")),
    };

    let reason = objeto
        .get("reason")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|texto| !texto.is_empty())
        .map(str::to_owned);

    if decision == Decision::Recusado && reason.is_none() {
        return Err(ApprovalError::Invalid("recusa precisa de motivo"));
    }

    Ok((decision, reason))
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use monitorboard_domain::Decision;
    use serde_json::json;

    use super::{ApprovalError, decisao};

    #[test]
    fn a_decision_is_approve_or_refuse() {
        assert_eq!(
            decisao(&json!({ "decision": "aprovado" })),
            Ok((Decision::Aprovado, None))
        );
        assert_eq!(
            decisao(&json!({ "decision": "pendente" })),
            Err(ApprovalError::Invalid("decisão fora da lista"))
        );
        assert_eq!(
            decisao(&json!({})),
            Err(ApprovalError::Invalid("decision obrigatória"))
        );
    }

    #[test]
    fn a_refusal_needs_a_reason() {
        assert_eq!(
            decisao(&json!({ "decision": "recusado" })),
            Err(ApprovalError::Invalid("recusa precisa de motivo"))
        );
        assert_eq!(
            decisao(&json!({ "decision": "recusado", "reason": "  " })),
            Err(ApprovalError::Invalid("recusa precisa de motivo"))
        );
        assert_eq!(
            decisao(&json!({ "decision": "recusado", "reason": " Data já ocupada " })),
            Ok((Decision::Recusado, Some("Data já ocupada".to_owned())))
        );
    }
}
