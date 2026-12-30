//! O que a rota das estatísticas devolve, no formato do Nest.

use monitorboard_domain::Dashboard;
use serde::Serialize;

/// O painel da home.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct DashboardResponse {
    /// Mensagens na caixa.
    pub inbox: i64,
    /// Não lidas.
    #[serde(rename = "inboxUnread")]
    pub inbox_unread: i64,
    /// Tarefas da pessoa.
    pub todo: i64,
    /// Dessas, as que faltam.
    #[serde(rename = "todoPending")]
    pub todo_pending: i64,
    /// Notificações não lidas.
    pub notifications: i64,
    /// Pessoas online agora.
    #[serde(rename = "onlineNow")]
    pub online_now: i64,
    /// Pessoas ativas na conta.
    #[serde(rename = "onlineTotal")]
    pub online_total: i64,
}

impl From<&Dashboard> for DashboardResponse {
    fn from(painel: &Dashboard) -> Self {
        Self {
            inbox: painel.inbox,
            inbox_unread: painel.inbox_unread,
            todo: painel.todo,
            todo_pending: painel.todo_pending,
            notifications: painel.notifications,
            online_now: painel.online_now,
            online_total: painel.online_total,
        }
    }
}
