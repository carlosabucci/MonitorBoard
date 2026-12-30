//! OKRs: o objetivo, o período e o progresso.
//!
//! Não existe tabela de resultado-chave no schema: o `OKR` guarda o próprio
//! progresso, e é ele que a barra da tela lê. O módulo não calcula média nem deriva
//! percentual — devolve o que o banco tem, como o Nest.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Um OKR como o banco o guarda.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Okr {
    /// Id.
    pub id: String,
    /// Título.
    pub title: String,
    /// Descrição.
    pub description: Option<String>,
    /// Progresso, de 0 a 100.
    pub progress: i32,
    /// Classe da cor da barra.
    pub color_class: String,
    /// Trimestre.
    pub quarter: String,
    /// Ano.
    pub year: i32,
    /// Projeto, quando o OKR é de um.
    pub project_id: Option<String>,
    /// Escopo: `company` (toda a empresa) ou `team`. Nulo = não definido.
    pub scope: Option<String>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
}

/// O que a criação pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewOkr {
    /// Título.
    pub title: String,
    /// Descrição.
    pub description: Option<String>,
    /// Progresso.
    pub progress: i32,
    /// Classe da cor.
    pub color_class: String,
    /// Trimestre.
    pub quarter: String,
    /// Ano.
    pub year: i32,
    /// Projeto.
    pub project_id: Option<String>,
    /// Escopo: `company` ou `team`.
    pub scope: Option<String>,
}

/// O que a edição pode mudar. `None` não mexe.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct OkrChange {
    /// Título.
    pub title: Option<String>,
    /// Descrição.
    pub description: Option<String>,
    /// Progresso.
    pub progress: Option<i32>,
    /// Classe da cor.
    pub color_class: Option<String>,
    /// Trimestre.
    pub quarter: Option<String>,
    /// Ano.
    pub year: Option<i32>,
    /// Projeto.
    pub project_id: Option<String>,
    /// Escopo: `company` ou `team`.
    pub scope: Option<String>,
}

/// Falha ao ler ou gravar OKRs.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum OkrStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// O OKR não existe.
    #[error("okr não encontrado")]
    NotFound,
}

/// Port: OKRs. O adapter vive na borda.
pub trait OkrRepository: Send + Sync {
    /// Todos os OKRs, do maior progresso para o menor.
    fn list(&self) -> Pin<Box<dyn Future<Output = Result<Vec<Okr>, OkrStoreError>> + Send + '_>>;

    /// Um OKR pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Okr>, OkrStoreError>> + Send + '_>>;

    /// Cria o OKR.
    fn create(
        &self,
        novo: NewOkr,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Okr, OkrStoreError>> + Send + '_>>;

    /// Aplica a edição e devolve o OKR novo.
    fn update(
        &self,
        id: &str,
        change: OkrChange,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Okr, OkrStoreError>> + Send + '_>>;

    /// Apaga o OKR.
    fn delete(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<(), OkrStoreError>> + Send + '_>>;
}
