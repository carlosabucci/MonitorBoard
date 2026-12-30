//! Corpo e resposta das rotas de projeto, com os nomes que o app já lê.

use monitorboard_domain::{Project, ProjectMember, ProjectUser};
use monitorboard_http::time::iso8601;
use serde::Serialize;
use time::OffsetDateTime;

use crate::service::{deadline_label, team};

/// Um projeto na lista, com os campos que o cartão monta.
#[derive(Debug, Clone, Serialize)]
pub struct ProjectCardResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Descrição.
    pub description: Option<String>,
    /// Progresso.
    pub progress: i32,
    /// Cor.
    pub color: String,
    /// Estado.
    pub status: &'static str,
    /// Texto do estado.
    #[serde(rename = "statusLabel")]
    pub status_label: String,
    /// Prazo, no rótulo pt-BR que o app mostra.
    pub deadline: Option<String>,
    /// Início.
    #[serde(rename = "startDate")]
    pub start_date: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: Option<String>,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: Option<String>,
    /// Membros com papel e conta.
    pub members: Vec<MemberResponse>,
    /// A contagem que o Prisma devolve em `_count`.
    #[serde(rename = "_count")]
    pub count: CountResponse,
    /// Iniciais dos membros, na ordem em que entraram.
    pub team: Vec<String>,
    /// As contas dos membros.
    #[serde(rename = "teamFull")]
    pub team_full: Vec<UserResponse>,
    /// Quantas tarefas o projeto tem.
    #[serde(rename = "taskCount")]
    pub task_count: i64,
    /// Fundo do selo de estado.
    #[serde(rename = "statusBg")]
    pub status_bg: &'static str,
    /// Cor do texto do selo.
    #[serde(rename = "statusColor")]
    pub status_color: &'static str,
    /// Tarefas por estado.
    pub tasks: TasksResponse,
    /// Situação do cartão, derivada: `todo`, `in_progress`, `in_review`, `late`,
    /// `paused`, `done` ou `cancelled`.
    pub situation: &'static str,
}

/// O projeto no detalhe: o `projectSelect` do Nest, sem os campos do cartão.
#[derive(Debug, Clone, Serialize)]
pub struct ProjectResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Descrição.
    pub description: Option<String>,
    /// Progresso.
    pub progress: i32,
    /// Cor.
    pub color: String,
    /// Estado.
    pub status: &'static str,
    /// Texto do estado.
    #[serde(rename = "statusLabel")]
    pub status_label: String,
    /// Prazo, em ISO.
    pub deadline: Option<String>,
    /// Início.
    #[serde(rename = "startDate")]
    pub start_date: Option<String>,
    /// Criação.
    #[serde(rename = "createdAt")]
    pub created_at: Option<String>,
    /// Última alteração.
    #[serde(rename = "updatedAt")]
    pub updated_at: Option<String>,
    /// Membros.
    pub members: Vec<MemberResponse>,
    /// Contagem de tarefas.
    #[serde(rename = "_count")]
    pub count: CountResponse,
}

/// Um membro do projeto.
#[derive(Debug, Clone, Serialize)]
pub struct MemberResponse {
    /// Papel.
    pub role: String,
    /// A conta.
    pub user: UserResponse,
}

/// A conta do membro.
#[derive(Debug, Clone, Serialize)]
pub struct UserResponse {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

/// A contagem que o Prisma devolve em `_count`.
#[derive(Debug, Clone, Serialize)]
pub struct CountResponse {
    /// Tarefas do projeto.
    pub tasks: i64,
}

/// As tarefas do projeto por estado que o cartão usa.
///
/// `total` é o mesmo número do `_count.tasks` e do `taskCount`, e conta como o
/// Prisma conta: sem filtrar `deletedAt`. `done` e `review` separam o que
/// terminou do que está em revisão, que é o que o cartão e o resumo da tela
/// precisam e a lista ainda não dizia.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct TasksResponse {
    /// Total de tarefas.
    pub total: i64,
    /// Concluídas.
    pub done: i64,
    /// Em revisão.
    pub review: i64,
}

impl From<ProjectUser> for UserResponse {
    fn from(user: ProjectUser) -> Self {
        Self {
            id: user.id,
            name: user.name,
            initials: user.initials,
            avatar_gradient: user.avatar_gradient,
        }
    }
}

impl From<&ProjectMember> for MemberResponse {
    fn from(membro: &ProjectMember) -> Self {
        Self {
            role: membro.role.clone(),
            user: UserResponse::from(membro.user.clone()),
        }
    }
}

impl From<&Project> for ProjectResponse {
    fn from(projeto: &Project) -> Self {
        Self {
            id: projeto.id.clone(),
            name: projeto.name.clone(),
            description: projeto.description.clone(),
            progress: projeto.progress,
            color: projeto.color.clone(),
            status: projeto.status.as_str(),
            status_label: projeto.status_label.clone(),
            deadline: projeto.deadline.map(iso8601),
            start_date: projeto.start_date.map(iso8601),
            created_at: projeto.created_at.map(iso8601),
            updated_at: projeto.updated_at.map(iso8601),
            members: projeto.members.iter().map(MemberResponse::from).collect(),
            count: CountResponse {
                tasks: projeto.task_count,
            },
        }
    }
}

impl ProjectCardResponse {
    /// O cartão do projeto, com a situação calculada para o instante dado.
    #[must_use]
    pub fn new(projeto: &Project, now: OffsetDateTime) -> Self {
        Self {
            id: projeto.id.clone(),
            name: projeto.name.clone(),
            description: projeto.description.clone(),
            progress: projeto.progress,
            color: projeto.color.clone(),
            status: projeto.status.as_str(),
            status_label: projeto.status_label.clone(),
            deadline: projeto.deadline.map(deadline_label),
            start_date: projeto.start_date.map(iso8601),
            created_at: projeto.created_at.map(iso8601),
            updated_at: projeto.updated_at.map(iso8601),
            members: projeto.members.iter().map(MemberResponse::from).collect(),
            count: CountResponse {
                tasks: projeto.task_count,
            },
            team: team(&projeto.members),
            team_full: projeto
                .members
                .iter()
                .map(|membro| UserResponse::from(membro.user.clone()))
                .collect(),
            task_count: projeto.task_count,
            status_bg: "var(--blue-tint)",
            status_color: "var(--blue)",
            tasks: TasksResponse {
                total: projeto.task_count,
                done: projeto.tasks_done,
                review: projeto.tasks_review,
            },
            situation: projeto.situation(now),
        }
    }
}
