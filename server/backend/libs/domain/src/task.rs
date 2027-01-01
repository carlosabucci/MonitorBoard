//! Tarefa: o recorte que a API lê hoje, com as regras que não dependem de banco.
//!
//! Os nomes (`todo`, `urgent`, ...) são os do enum do Prisma: é o que está gravado
//! na coluna, e a listagem ordena por eles.

use time::OffsetDateTime;

use crate::actor::{Actor, TaskScope};

/// Estado de uma tarefa, na ordem declarada no schema Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskStatus {
    /// Ainda não começou.
    Todo,
    /// Em andamento.
    InProgress,
    /// Esperando revisão.
    Review,
    /// Concluída.
    Done,
    /// Cancelada.
    Cancelled,
}

impl TaskStatus {
    /// Nome que o banco guarda e a API responde.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Todo => "todo",
            Self::InProgress => "in_progress",
            Self::Review => "review",
            Self::Done => "done",
            Self::Cancelled => "cancelled",
        }
    }

    /// Lê o nome gravado na coluna.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        match raw {
            "todo" => Some(Self::Todo),
            "in_progress" => Some(Self::InProgress),
            "review" => Some(Self::Review),
            "done" => Some(Self::Done),
            "cancelled" => Some(Self::Cancelled),
            _ => None,
        }
    }
}

/// Prioridade de uma tarefa, na ordem declarada no schema Prisma.
///
/// A ordem importa: `priority desc` devolve `urgent` primeiro porque o enum do
/// Postgres declara `low, medium, high, urgent`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskPriority {
    /// Baixa.
    Low,
    /// Média, o padrão do banco.
    Medium,
    /// Alta.
    High,
    /// Urgente.
    Urgent,
}

impl TaskPriority {
    /// Nome que o banco guarda e a API responde.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Low => "low",
            Self::Medium => "medium",
            Self::High => "high",
            Self::Urgent => "urgent",
        }
    }

    /// Lê o nome gravado na coluna.
    #[must_use]
    pub fn from_db(raw: &str) -> Option<Self> {
        match raw {
            "low" => Some(Self::Low),
            "medium" => Some(Self::Medium),
            "high" => Some(Self::High),
            "urgent" => Some(Self::Urgent),
            _ => None,
        }
    }
}

/// Filtro de status da listagem, como o `?filter=` do contrato.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskFilter {
    /// Todas as tarefas não removidas.
    All,
    /// `todo`, `in_progress` e `review`.
    Pending,
    /// Só `done`.
    Done,
}

impl TaskFilter {
    /// Lê o `?filter=`: só `pending` e `done` filtram; qualquer outro valor lista tudo.
    #[must_use]
    pub fn parse(raw: Option<&str>) -> Self {
        match raw {
            Some("pending") => Self::Pending,
            Some("done") => Self::Done,
            _ => Self::All,
        }
    }
}

/// Pessoa que aparece na tarefa: responsável ou criador.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskUser {
    /// Identificador do usuário.
    pub id: String,
    /// Nome como o app mostra.
    pub name: String,
    /// Iniciais para o avatar.
    pub initials: String,
    /// Gradiente do avatar; o criador não tem, por isso é opcional.
    pub avatar_gradient: Option<String>,
}

/// Projeto ao qual a tarefa pertence.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskProject {
    /// Identificador do projeto.
    pub id: String,
    /// Nome do projeto.
    pub name: String,
}

/// Uma tarefa, com o que a listagem lê.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Task {
    /// Identificador da tarefa.
    pub id: String,
    /// Título.
    pub title: String,
    /// Descrição, quando existe.
    pub description: Option<String>,
    /// Etiqueta livre.
    pub tag: String,
    /// Classe CSS da etiqueta.
    pub tag_class: String,
    /// Estado.
    pub status: TaskStatus,
    /// Prioridade.
    pub priority: TaskPriority,
    /// Prazo, quando existe.
    pub due_date: Option<OffsetDateTime>,
    /// Quando foi concluída, quando foi.
    pub completed_at: Option<OffsetDateTime>,
    /// Criação.
    pub created_at: OffsetDateTime,
    /// Última alteração.
    pub updated_at: OffsetDateTime,
    /// Responsável, quando existe.
    pub assignee: Option<TaskUser>,
    /// Quem criou.
    pub creator: TaskUser,
    /// Projeto, quando existe.
    pub project: Option<TaskProject>,
}

impl Task {
    /// Se a tarefa está concluída: o `done` da resposta sai daqui.
    #[must_use]
    pub fn is_done(&self) -> bool {
        self.status == TaskStatus::Done
    }

    /// Quem pode editar: cargo de administração, o criador ou o responsável.
    #[must_use]
    pub fn can_edit(&self, actor: &Actor) -> bool {
        actor.is_admin()
            || self.creator.id == actor.id
            || self
                .assignee
                .as_ref()
                .is_some_and(|user| user.id == actor.id)
    }

    /// Quem pode remover: cargo de administração ou o criador.
    #[must_use]
    pub fn can_delete(&self, actor: &Actor) -> bool {
        actor.is_admin() || self.creator.id == actor.id
    }
}

/// Registro que a criação de uma tarefa deixa na atividade da equipe.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskActivity {
    /// Identificador do registro.
    pub id: String,
    /// Quem gerou o registro.
    pub user_id: Option<String>,
    /// Texto com os nomes entre chaves, como o app espera.
    pub text: String,
    /// Partes do texto que vão em negrito.
    pub bold_parts: Vec<String>,
    /// Cor do ponto na lista.
    pub dot_color: String,
}

impl TaskActivity {
    /// Registro "fulano criou a tarefa x", no formato do `TasksService`.
    #[must_use]
    pub fn created(id: impl Into<String>, actor_id: &str, actor_name: &str, title: &str) -> Self {
        Self {
            id: id.into(),
            user_id: Some(actor_id.to_owned()),
            text: format!("{{{actor_name}}} criou a tarefa {{{title}}}"),
            bold_parts: vec![actor_name.to_owned(), title.to_owned()],
            dot_color: "var(--blue)".to_owned(),
        }
    }
}

/// Números do topo da tela de tarefas.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TaskStats {
    /// Tarefas visíveis para quem pediu.
    pub total: i64,
    /// `todo`, `in_progress` e `review`.
    pub pending: i64,
    /// `done`.
    pub done: i64,
    /// `urgent` que ainda não foi concluída.
    pub urgent: i64,
}

/// Um dia do gráfico de tarefas: quantas nasceram e quantas foram concluídas.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskChartDay {
    /// O dia, em `AAAA-MM-DD`.
    pub date: String,
    /// Tarefas criadas no dia.
    pub created: i64,
    /// Tarefas concluídas no dia.
    pub completed: i64,
}

/// Uma página da listagem: as linhas e o total que casa com o filtro.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskPage {
    /// Tarefas desta página.
    pub tasks: Vec<Task>,
    /// Total de tarefas que casam com o filtro, na tabela inteira.
    pub total: i64,
}

/// O que a listagem pede ao repositório.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskQuery {
    /// Quais tarefas: todas, ou só as do usuário.
    pub scope: TaskScope,
    /// Filtro de status.
    pub filter: TaskFilter,
    /// Linhas por página, já limitado.
    pub limit: i64,
    /// Linhas a pular.
    pub offset: i64,
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{TaskFilter, TaskPriority, TaskStatus};

    #[test]
    fn status_names_match_the_prisma_enum() {
        assert_eq!(TaskStatus::Todo.as_str(), "todo");
        assert_eq!(TaskStatus::InProgress.as_str(), "in_progress");
        assert_eq!(TaskStatus::Review.as_str(), "review");
        assert_eq!(TaskStatus::Done.as_str(), "done");
        assert_eq!(TaskStatus::Cancelled.as_str(), "cancelled");
        assert_eq!(TaskStatus::from_db("done"), Some(TaskStatus::Done));
        assert_eq!(TaskStatus::from_db("feito"), None);
    }

    #[test]
    fn priority_names_match_the_prisma_enum() {
        assert_eq!(TaskPriority::Low.as_str(), "low");
        assert_eq!(TaskPriority::Urgent.as_str(), "urgent");
        assert_eq!(TaskPriority::from_db("urgent"), Some(TaskPriority::Urgent));
        assert_eq!(TaskPriority::from_db("Urgent"), None);
    }

    #[test]
    fn only_pending_and_done_filter() {
        assert_eq!(TaskFilter::parse(Some("pending")), TaskFilter::Pending);
        assert_eq!(TaskFilter::parse(Some("done")), TaskFilter::Done);
        assert_eq!(TaskFilter::parse(Some("tudo")), TaskFilter::All);
        assert_eq!(TaskFilter::parse(None), TaskFilter::All);
    }
}
