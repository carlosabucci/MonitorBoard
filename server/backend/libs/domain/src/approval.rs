//! Fila de aprovação: o pedido de uma feature e a decisão de quem aprova.
//!
//! Um pedido de férias, uma despesa com recibo e (depois) uma compra são o mesmo
//! gesto, então passam pela mesma tabela e pela mesma decisão. A fila não conhece
//! a regra de negócio de cada feature: ela guarda o pedido, a decisão e quem
//! decidiu, e a feature dona reage à decisão.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// De que é o pedido, no enum `ApprovalKind` do banco.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApprovalKind {
    /// Férias e ausências (#957).
    Ferias,
    /// Despesa com recibo (#958).
    Despesa,
    /// Compra.
    Compra,
}

impl ApprovalKind {
    /// Os três tipos.
    pub const ALL: [Self; 3] = [Self::Ferias, Self::Despesa, Self::Compra];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Ferias => "ferias",
            Self::Despesa => "despesa",
            Self::Compra => "compra",
        }
    }

    /// O tipo a partir do texto do banco (ou do filtro da rota).
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|tipo| tipo.as_str() == raw)
    }
}

/// Em que pé está o pedido, no enum `ApprovalDecision` do banco.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    /// Esperando decisão.
    Pendente,
    /// Aprovado.
    Aprovado,
    /// Recusado.
    Recusado,
}

impl Decision {
    /// Os três estados.
    pub const ALL: [Self; 3] = [Self::Pendente, Self::Aprovado, Self::Recusado];

    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Pendente => "pendente",
            Self::Aprovado => "aprovado",
            Self::Recusado => "recusado",
        }
    }

    /// O estado a partir do texto do banco.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|estado| estado.as_str() == raw)
    }
}

/// Quem pediu, no recorte que a fila mostra.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Requester {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
}

/// Um pedido na fila.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Approval {
    /// Id.
    pub id: String,
    /// De que é o pedido.
    pub kind: ApprovalKind,
    /// Id do registro na tabela da feature.
    pub subject_id: String,
    /// Quem pediu.
    pub requested_by_id: String,
    /// Quem decidiu, quando já houve decisão.
    pub decided_by_id: Option<String>,
    /// Estado.
    pub decision: Decision,
    /// Motivo, obrigatório na recusa.
    pub reason: Option<String>,
    /// Quando foi decidido.
    pub decided_at: Option<OffsetDateTime>,
    /// Quando foi pedido.
    pub created_at: OffsetDateTime,
    /// Quem pediu, quando a conta ainda existe.
    pub requester: Option<Requester>,
}

/// O filtro da fila.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ApprovalQuery {
    /// Só os pedidos deste tipo.
    pub kind: Option<ApprovalKind>,
    /// Só os pedidos neste estado.
    pub decision: Option<Decision>,
    /// Só os pedidos desta pessoa.
    pub requested_by: Option<String>,
    /// Teto de linhas.
    pub limit: i64,
}

/// O que a criação de um pedido pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewApproval {
    /// De que é o pedido.
    pub kind: ApprovalKind,
    /// Id do registro na tabela da feature.
    pub subject_id: String,
    /// Quem pediu.
    pub requested_by_id: String,
}

/// Falha do store da fila.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ApprovalStoreError {
    /// O pedido não existe.
    #[error("Pedido não encontrado")]
    NotFound,
    /// O estado mudou embaixo de quem decidia.
    #[error("Pedido já decidido")]
    Conflict,
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
}

/// O que o serviço da fila precisa do banco.
pub trait ApprovalRepository: Send + Sync {
    /// Abre um pedido pendente e devolve o que ficou gravado.
    ///
    /// Quem abre é a feature dona (férias, despesa, compra), no mesmo instante em
    /// que grava o próprio registro: o pedido nasce pendente, e a fila não conhece
    /// a regra de negócio de cada uma.
    fn create(
        &self,
        novo: NewApproval,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Approval, ApprovalStoreError>> + Send + '_>>;

    /// Os pedidos do filtro, do mais recente para o mais antigo.
    fn list(
        &self,
        query: &ApprovalQuery,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Approval>, ApprovalStoreError>> + Send + '_>>;

    /// Um pedido pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Approval, ApprovalStoreError>> + Send + '_>>;

    /// Grava a decisão, com a trilha de auditoria na mesma transação.
    ///
    /// A decisão só vale sobre pedido pendente: o `UPDATE` condicional devolve
    /// [`ApprovalStoreError::Conflict`] quando outro já decidiu, e é o banco que
    /// garante isso, não uma checagem antes.
    fn decide(
        &self,
        id: &str,
        decided_by_id: &str,
        decision: Decision,
        reason: Option<String>,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Approval, ApprovalStoreError>> + Send + '_>>;
}
