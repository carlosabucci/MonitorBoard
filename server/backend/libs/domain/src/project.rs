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
use time::{OffsetDateTime, UtcOffset};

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
    /// Quantas tarefas já terminaram.
    pub tasks_done: i64,
    /// Quantas tarefas estão em revisão.
    pub tasks_review: i64,
}

/// O fuso do app: `America/Sao_Paulo`, o mesmo que o e-mail do Nest usa.
///
/// O Brasil não tem horário de verão desde 2019, então o deslocamento é fixo em
/// -03:00. Comparar o dia em UTC marcaria "atrasado" às 21h do dia anterior em São
/// Paulo, que é o dia que a pessoa ainda está vivendo.
const APP_OFFSET_SECONDS: i32 = -3 * 3600;

/// O dia de calendário no fuso do app: `(ano, mês, dia)`.
fn dia_no_app(instante: OffsetDateTime) -> (i32, u8, u8) {
    let deslocamento = UtcOffset::from_whole_seconds(APP_OFFSET_SECONDS).unwrap_or(UtcOffset::UTC);
    let local = instante.to_offset(deslocamento);

    (local.year(), u8::from(local.month()), local.day())
}

/// O dia de calendário do prazo, em UTC.
///
/// O prazo é gravado como a data à meia-noite UTC (`2026-12-29T00:00:00Z`), e é essa
/// data que a tela mostra. Quem compara com "hoje" é o dia do app: o prazo vence
/// quando o dia em São Paulo passa da data gravada, não quando o relógio UTC vira.
fn dia_do_prazo(prazo: OffsetDateTime) -> (i32, u8, u8) {
    (prazo.year(), u8::from(prazo.month()), prazo.day())
}

impl Project {
    /// A situação do cartão, derivada do que o projeto já tem.
    ///
    /// Não é coluna: sai do estado, do prazo, do progresso e das tarefas. A ordem
    /// abaixo é a mesma nas duas APIs, e é ela que decide o que o app pinta:
    /// cancelado, concluído, pausado, atrasado, em revisão, em andamento, a fazer.
    #[must_use]
    pub fn situation(&self, now: OffsetDateTime) -> &'static str {
        if self.status == ProjectStatus::Cancelled {
            return "cancelled";
        }
        // Progresso 100 vence o estado: um projeto com todas as tarefas fechadas está
        // concluído mesmo que ninguém tenha trocado o `status` para `completed`.
        if self.status == ProjectStatus::Completed || self.progress >= 100 {
            return "done";
        }
        if self.status == ProjectStatus::OnHold {
            return "paused";
        }
        if self
            .deadline
            .is_some_and(|prazo| dia_do_prazo(prazo) < dia_no_app(now))
        {
            return "late";
        }
        if self.tasks_review > 0 {
            return "in_review";
        }
        if self.progress > 0 || self.tasks_done > 0 {
            return "in_progress";
        }
        "todo"
    }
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

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    fn projeto(status: ProjectStatus, progress: i32, done: i64, review: i64) -> Project {
        Project {
            id: "p1".to_owned(),
            name: "Projeto".to_owned(),
            description: None,
            progress,
            color: "var(--blue)".to_owned(),
            status,
            status_label: "Em andamento".to_owned(),
            deadline: Some(datetime!(2026-12-20 00:00 UTC)),
            start_date: None,
            created_at: None,
            updated_at: None,
            members: Vec::new(),
            task_count: done + review,
            tasks_done: done,
            tasks_review: review,
        }
    }

    /// Prazo em 20/12 e `now` em 30/12: o cartão tem que virar `late`.
    #[test]
    fn prazo_vencido_e_atrasado() {
        let agora = datetime!(2026-12-30 10:00 UTC);

        assert_eq!(
            projeto(ProjectStatus::Active, 40, 1, 0).situation(agora),
            "late"
        );
    }

    #[test]
    fn concluido_ganha_do_prazo() {
        let agora = datetime!(2026-12-30 10:00 UTC);

        assert_eq!(
            projeto(ProjectStatus::Completed, 100, 3, 0).situation(agora),
            "done"
        );
        assert_eq!(
            projeto(ProjectStatus::Active, 100, 3, 0).situation(agora),
            "done"
        );
    }

    #[test]
    fn revisao_ganha_de_andamento() {
        let agora = datetime!(2026-12-01 10:00 UTC);

        assert_eq!(
            projeto(ProjectStatus::Active, 40, 1, 2).situation(agora),
            "in_review"
        );
        assert_eq!(
            projeto(ProjectStatus::Active, 40, 1, 0).situation(agora),
            "in_progress"
        );
        assert_eq!(
            projeto(ProjectStatus::Planning, 0, 0, 0).situation(agora),
            "todo"
        );
    }

    /// Prazo em 29/12 e `now` às 21h30 de 29/12 em São Paulo (00h30 UTC do dia 30):
    /// ainda é o dia do prazo para quem está usando o app.
    #[test]
    fn o_dia_do_prazo_conta_no_fuso_do_app() {
        let mut com_prazo = projeto(ProjectStatus::Active, 40, 1, 0);
        com_prazo.deadline = Some(datetime!(2026-12-29 00:00 UTC));

        assert_eq!(
            com_prazo.situation(datetime!(2026-12-30 00:30 UTC)),
            "in_progress"
        );
        assert_eq!(com_prazo.situation(datetime!(2026-12-30 03:30 UTC)), "late");
    }

    #[test]
    fn pausado_e_cancelado_nao_viram_atrasado() {
        let agora = datetime!(2026-12-30 10:00 UTC);

        assert_eq!(
            projeto(ProjectStatus::OnHold, 10, 1, 0).situation(agora),
            "paused"
        );
        assert_eq!(
            projeto(ProjectStatus::Cancelled, 10, 1, 0).situation(agora),
            "cancelled"
        );
    }
}
