//! Estatísticas: o painel agregado da home, em sete contadores.
//!
//! É leitura cara — agrega mensagens, tarefas, notificações e pessoas numa resposta
//! só — e por isso entra na família de leitura cara do limite de requisição (#838),
//! junto de `/reports`. Nada aqui conhece HTTP nem banco.

use std::future::Future;
use std::pin::Pin;

/// O painel da home, no formato do Nest.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct Dashboard {
    /// Mensagens na caixa de quem chamou, contando os avisos dos outros.
    pub inbox: i64,
    /// Dessas, as que ainda não foram lidas.
    pub inbox_unread: i64,
    /// Tarefas em que a pessoa aparece como responsável ou criadora.
    pub todo: i64,
    /// Dessas, as que ainda não terminaram.
    pub todo_pending: i64,
    /// Notificações não lidas.
    pub notifications: i64,
    /// Pessoas online agora.
    pub online_now: i64,
    /// Pessoas ativas na conta.
    pub online_total: i64,
}

/// Falha do store das estatísticas.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum StatsStoreError {
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
}

/// O que o serviço das estatísticas precisa do banco.
pub trait StatsRepository: Send + Sync {
    /// Os sete contadores do painel de uma pessoa.
    fn dashboard(
        &self,
        user_id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Dashboard, StatsStoreError>> + Send + '_>>;
}
