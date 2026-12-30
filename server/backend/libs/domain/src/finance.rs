//! Finanças: os lançamentos, os agregados e a folha.
//!
//! O dinheiro atravessa este módulo como `f64` **de propósito**: é o que o Nest faz
//! (`Number(t.amount)` a cada soma) e o teste de contrato compara número com número.
//! O valor que vem do banco é `numeric(15,2)` lido como `float8`, que é a mesma
//! conversão do Prisma, e o arredondamento é o do JavaScript (`Math.round`, e o
//! `toLocaleString` na formatação). A divergência com o §8 da #155 está registrada
//! em `docs/contract-divergences.md`.

use std::future::Future;
use std::pin::Pin;

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

/// Tipo do lançamento, como o enum `TransactionType` do Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransactionType {
    /// Entrada.
    Revenue,
    /// Saída.
    Expense,
    /// Transferência, que não entra em receita nem em despesa.
    Transfer,
}

impl TransactionType {
    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Revenue => "revenue",
            Self::Expense => "expense",
            Self::Transfer => "transfer",
        }
    }

    /// O tipo a partir do texto do banco.
    #[must_use]
    pub fn from_db(valor: &str) -> Option<Self> {
        match valor {
            "revenue" => Some(Self::Revenue),
            "expense" => Some(Self::Expense),
            "transfer" => Some(Self::Transfer),
            _outro => None,
        }
    }
}

/// Estado do pagamento, como o enum `PaymentStatus` do Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PaymentStatus {
    /// Pago (ou recebido, quando o lançamento é receita).
    Paid,
    /// Ainda a pagar.
    Pending,
}

impl PaymentStatus {
    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Paid => "paid",
            Self::Pending => "pending",
        }
    }

    /// O estado a partir do texto do banco.
    #[must_use]
    pub fn from_db(valor: &str) -> Option<Self> {
        match valor {
            "paid" => Some(Self::Paid),
            "pending" => Some(Self::Pending),
            _outro => None,
        }
    }
}

/// Um lançamento como o banco o guarda.
#[derive(Debug, Clone, PartialEq)]
pub struct FinanceTransaction {
    /// Id.
    pub id: String,
    /// Descrição.
    pub description: String,
    /// Valor, sempre positivo no banco.
    pub amount: f64,
    /// Tipo.
    pub transaction_type: TransactionType,
    /// Categoria.
    pub category: String,
    /// Etiqueta.
    pub tag: String,
    /// Cor da etiqueta.
    pub tag_color: String,
    /// Estado do pagamento: `paid` ou `pending`. Nulo = não definido.
    pub status: Option<PaymentStatus>,
    /// Quando aconteceu.
    pub date: OffsetDateTime,
    /// Quem lançou.
    pub created_by_id: Option<String>,
    /// Criação.
    pub created_at: OffsetDateTime,
}

/// O que a criação pede.
#[derive(Debug, Clone, PartialEq)]
pub struct NewTransaction {
    /// Descrição.
    pub description: String,
    /// Valor.
    pub amount: f64,
    /// Tipo.
    pub transaction_type: TransactionType,
    /// Categoria.
    pub category: String,
    /// Etiqueta.
    pub tag: String,
    /// Cor da etiqueta.
    pub tag_color: String,
    /// Estado do pagamento: `paid` ou `pending`.
    pub status: Option<PaymentStatus>,
    /// Quando aconteceu.
    pub date: OffsetDateTime,
    /// Quem lançou.
    pub created_by_id: String,
}

/// O que a edição pode mudar. `None` não mexe.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct TransactionChange {
    /// Descrição.
    pub description: Option<String>,
    /// Valor.
    pub amount: Option<f64>,
    /// Tipo.
    pub transaction_type: Option<TransactionType>,
    /// Categoria.
    pub category: Option<String>,
    /// Etiqueta.
    pub tag: Option<String>,
    /// Cor da etiqueta.
    pub tag_color: Option<String>,
    /// Estado do pagamento.
    pub status: Option<PaymentStatus>,
    /// Quando aconteceu.
    pub date: Option<OffsetDateTime>,
}

/// O filtro da lista, já validado.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TransactionQuery {
    /// Tipo, quando não é `all`.
    pub transaction_type: Option<TransactionType>,
    /// Categoria, por trecho e sem diferenciar maiúscula.
    pub category: Option<String>,
    /// Busca na descrição, por trecho e sem diferenciar maiúscula.
    pub search: Option<String>,
    /// Início do período.
    pub from: Option<OffsetDateTime>,
    /// Fim do período.
    pub to: Option<OffsetDateTime>,
    /// Página, a partir de 1.
    pub page: i64,
    /// Tamanho da página.
    pub limit: i64,
}

/// Uma página da lista.
#[derive(Debug, Clone, PartialEq)]
pub struct TransactionPage {
    /// As linhas.
    pub rows: Vec<FinanceTransaction>,
    /// Quantas existem no filtro.
    pub total: i64,
}

/// A conta que entra na folha.
#[derive(Debug, Clone, PartialEq)]
pub struct PayrollUser {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Departamento.
    pub dept: String,
    /// Cargo, no texto do banco.
    pub role: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
    /// Desde quando está na conta.
    pub created_at: OffsetDateTime,
}

/// Falha ao ler ou gravar lançamentos.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FinanceStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// O lançamento não existe.
    #[error("transação não encontrada")]
    NotFound,
}

/// Port: finanças. O adapter vive na borda.
pub trait FinanceRepository: Send + Sync {
    /// Todos os lançamentos, do mais recente para o mais antigo.
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<FinanceTransaction>, FinanceStoreError>> + Send + '_>>;

    /// Uma página da lista, com o total do filtro.
    fn page(
        &self,
        query: TransactionQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TransactionPage, FinanceStoreError>> + Send + '_>>;

    /// Um lançamento pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<
        Box<dyn Future<Output = Result<Option<FinanceTransaction>, FinanceStoreError>> + Send + '_>,
    >;

    /// Grava o lançamento.
    fn create(
        &self,
        novo: NewTransaction,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<FinanceTransaction, FinanceStoreError>> + Send + '_>>;

    /// Aplica a edição e devolve o lançamento novo.
    fn update(
        &self,
        id: &str,
        change: TransactionChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<FinanceTransaction, FinanceStoreError>> + Send + '_>>;

    /// Apaga o lançamento.
    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), FinanceStoreError>> + Send + '_>>;

    /// As categorias distintas, em ordem alfabética.
    fn categories(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<String>, FinanceStoreError>> + Send + '_>>;

    /// As contas ativas que entram na folha.
    fn payroll_users(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<PayrollUser>, FinanceStoreError>> + Send + '_>>;
}
