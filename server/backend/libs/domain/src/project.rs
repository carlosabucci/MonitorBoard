//! Projetos: a lista com membros e contagem de tarefas, o detalhe e a escrita.
//!
//! A lista é uma consulta só: os membros vêm agregados em `json_agg` e a contagem
//! de tarefas num subselect, então não existe N+1 por projeto. A formatação do
//! prazo (`12 de jan.`) é do servidor hoje, porque é o que o Nest devolve — a regra
//! do CONTRIBUTING diz que texto de interface sai do app, e isso está registrado
//! como divergência.

use std::future::Future;
use std::pin::Pin;

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

/// Estado do projeto, como o enum `ProjectStatus` do Prisma.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProjectStatus {
    /// Em planejamento.
    Planning,
    /// Em andamento.
    Active,
    /// Pausado.
    OnHold,
    /// Concluído.
    Completed,
    /// Cancelado.
    Cancelled,
}

impl ProjectStatus {
    /// O texto que o banco guarda.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Planning => "planning",
            Self::Active => "active",
            Self::OnHold => "on_hold",
            Self::Completed => "completed",
            Self::Cancelled => "cancelled",
        }
    }

    /// O estado a partir do texto do banco.
    #[must_use]
    pub fn from_db(valor: &str) -> Option<Self> {
        match valor {
            "planning" => Some(Self::Planning),
            "active" => Some(Self::Active),
            "on_hold" => Some(Self::OnHold),
            "completed" => Some(Self::Completed),
            "cancelled" => Some(Self::Cancelled),
            _outro => None,
        }
    }
}

/// Um membro do projeto, como o `members.select` do Nest.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProjectMember {
    /// Papel no projeto: `owner` ou `member`.
    pub role: String,
    /// A conta.
    pub user: ProjectUser,
}

/// A conta que aparece no avatar do cartão.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ProjectUser {
    /// Id.
    pub id: String,
    /// Nome exibido.
    pub name: String,
    /// Iniciais.
    pub initials: String,
    /// Gradiente do avatar.
    #[serde(rename = "avatarGradient")]
    pub avatar_gradient: String,
}

/// Um projeto como o banco o guarda.
#[derive(Debug, Clone, PartialEq)]
pub struct Project {
    /// Id.
    pub id: String,
    /// Nome.
    pub name: String,
    /// Descrição.
    pub description: Option<String>,
    /// Progresso, 0 a 100.
    pub progress: i32,
    /// Cor do cartão.
    pub color: String,
    /// Estado.
    pub status: ProjectStatus,
    /// Texto do estado, que o app mostra.
    pub status_label: String,
    /// Prazo.
    pub deadline: Option<OffsetDateTime>,
    /// Início.
    pub start_date: Option<OffsetDateTime>,
    /// Criação.
    pub created_at: Option<OffsetDateTime>,
    /// Última alteração.
    pub updated_at: Option<OffsetDateTime>,
    /// Membros, com papel e conta.
    pub members: Vec<ProjectMember>,
    /// Quantas tarefas o projeto tem.
    pub task_count: i64,
}

/// O que a criação pede.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewProject {
    /// Nome.
    pub name: String,
    /// Descrição.
    pub description: Option<String>,
    /// Cor.
    pub color: String,
    /// Prazo.
    pub deadline: Option<OffsetDateTime>,
    /// Quem cria, que entra como `owner`.
    pub creator_id: String,
    /// Os demais membros, que entram como `member`.
    pub member_ids: Vec<String>,
}

/// O que a edição pode mudar. `None` não mexe.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ProjectChange {
    /// Nome.
    pub name: Option<String>,
    /// Descrição.
    pub description: Option<String>,
    /// Cor.
    pub color: Option<String>,
    /// Prazo.
    pub deadline: Option<OffsetDateTime>,
    /// Progresso.
    pub progress: Option<i32>,
    /// Estado.
    pub status: Option<ProjectStatus>,
    /// Texto do estado.
    pub status_label: Option<String>,
}

/// Falha ao ler ou gravar projetos.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ProjectStoreError {
    /// O banco não respondeu ou recusou a consulta.
    #[error("banco indisponivel: {0}")]
    Unavailable(String),
    /// O projeto não existe (ou já foi removido).
    #[error("projeto não encontrado")]
    NotFound,
}

/// Port: projetos. O adapter vive na borda.
pub trait ProjectRepository: Send + Sync {
    /// Todos os projetos vivos, do mais recente para o mais antigo, cada um com
    /// membros e contagem de tarefas numa consulta só.
    fn list(
        &self,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<Project>, ProjectStoreError>> + Send + '_>>;

    /// Um projeto vivo pelo id.
    fn find(
        &self,
        id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Project>, ProjectStoreError>> + Send + '_>>;

    /// Cria o projeto com os membros e grava a atividade.
    fn create(
        &self,
        novo: NewProject,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Project, ProjectStoreError>> + Send + '_>>;

    /// Aplica a edição e devolve o projeto novo.
    fn update(
        &self,
        id: &str,
        change: ProjectChange,
    ) -> Pin<Box<dyn Future<Output = Result<Project, ProjectStoreError>> + Send + '_>>;

    /// Marca o projeto como removido, guardando a linha.
    fn soft_delete(
        &self,
        id: &str,
        now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<(), ProjectStoreError>> + Send + '_>>;
}
