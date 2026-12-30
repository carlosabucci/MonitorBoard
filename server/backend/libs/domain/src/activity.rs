//! Atividade: a linha do feed que as telas leem, com quem a gerou.
//!
//! O Rust já escreve nesta tabela (publicação de comunicado, escrita de tarefa); este
//! módulo é a leitura. O texto relativo ("Há 5 min") nasce aqui porque é o que o Nest
//! devolve, e a forma dele é contrato.

use std::future::Future;
use std::pin::Pin;

use time::OffsetDateTime;

/// Quem gerou a atividade, recortado como o `include` do Prisma.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ActivityUser {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais do avatar.
    pub initials: String,
    /// Gradiente do avatar.
    pub avatar_gradient: String,
}

/// Uma linha do feed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Activity {
    /// Id.
    pub id: String,
    /// O que aconteceu, com as partes em negrito em `bold_parts`.
    pub text: String,
    /// Partes do texto que a tela destaca.
    pub bold_parts: Vec<String>,
    /// Cor do ponto.
    pub dot_color: String,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Quem gerou, quando ainda existe.
    pub user: Option<ActivityUser>,
}

/// Falha ao ler a atividade.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ActivityStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
}

/// Port: atividade. O adapter vive na borda.
pub trait ActivityRepository: Send + Sync {
    /// As últimas atividades, da mais recente para a mais antiga.
    fn list(
        &self,
        limit: i64,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Activity>, ActivityStoreError>> + Send + '_>>;
}
