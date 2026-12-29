//! Projetos: a lista com os cartões prontos, o detalhe e a escrita.

use std::sync::Arc;

use monitorboard_domain::{
    NewProject, Project, ProjectChange, ProjectMember, ProjectRepository, ProjectStatus,
    ProjectStoreError,
};
use serde_json::Value;
use time::{OffsetDateTime, macros::format_description};

/// Maior nome aceito.
pub const MAX_NAME: usize = 200;

/// Cor padrão do cartão.
pub const DEFAULT_COLOR: &str = "var(--blue)";

/// Falha no módulo, com a mensagem que o Nest responde no mesmo caso.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ProjectError {
    /// Projeto que não existe ou já foi removido.
    #[error("Projeto não encontrado")]
    NotFound,
    /// Campo fora da regra do schema.
    #[error("{0}")]
    Invalid(&'static str),
    /// O banco não respondeu.
    #[error("banco indisponivel: {0}")]
    Store(String),
}

impl From<ProjectStoreError> for ProjectError {
    fn from(error: ProjectStoreError) -> Self {
        match error {
            ProjectStoreError::NotFound => Self::NotFound,
            ProjectStoreError::Unavailable(motivo) => Self::Store(motivo),
        }
    }
}

/// As regras do módulo.
#[derive(Clone)]
pub struct ProjectService {
    projects: Arc<dyn ProjectRepository>,
}

impl ProjectService {
    /// Junta o repositório de projetos.
    #[must_use]
    pub fn new(projects: Arc<dyn ProjectRepository>) -> Self {
        Self { projects }
    }

    /// Todos os projetos vivos.
    ///
    /// # Errors
    ///
    /// Returns [`ProjectError::Store`] when the database does not answer.
    pub async fn list(&self) -> Result<Vec<Project>, ProjectError> {
        Ok(self.projects.list().await?)
    }

    /// Um projeto pelo id.
    ///
    /// # Errors
    ///
    /// Returns [`ProjectError::NotFound`] when the project does not exist.
    pub async fn find(&self, id: &str) -> Result<Project, ProjectError> {
        self.projects.find(id).await?.ok_or(ProjectError::NotFound)
    }

    /// Cria o projeto com o criador como `owner` e os demais como `member`.
    ///
    /// # Errors
    ///
    /// Returns [`ProjectError::Invalid`] for a field out of the schema and
    /// [`ProjectError::Store`] for the database.
    pub async fn create(
        &self,
        corpo: &Value,
        creator_id: &str,
        now: OffsetDateTime,
    ) -> Result<Project, ProjectError> {
        let novo = new_project(corpo, creator_id)?;

        Ok(self.projects.create(novo, now).await?)
    }

    /// Aplica a edição.
    ///
    /// # Errors
    ///
    /// Returns [`ProjectError::NotFound`] for a gone project and
    /// [`ProjectError::Invalid`] for a field out of the schema.
    pub async fn update(&self, id: &str, corpo: &Value) -> Result<Project, ProjectError> {
        self.find(id).await?;
        let change = project_change(corpo)?;

        Ok(self.projects.update(id, change).await?)
    }

    /// Remove o projeto, guardando a linha.
    ///
    /// # Errors
    ///
    /// Returns [`ProjectError::NotFound`] for a gone project.
    pub async fn remove(&self, id: &str, now: OffsetDateTime) -> Result<String, ProjectError> {
        self.find(id).await?;
        self.projects.soft_delete(id, now).await?;

        Ok("Projeto removido".to_owned())
    }
}

/// Traduz o corpo da criação no comando do domínio, com a regra do
/// `CreateProjectSchema`.
///
/// # Errors
///
/// Returns [`ProjectError::Invalid`] with the message of the rule that failed.
pub fn new_project(corpo: &Value, creator_id: &str) -> Result<NewProject, ProjectError> {
    let objeto = corpo
        .as_object()
        .ok_or(ProjectError::Invalid("Corpo invalido"))?;

    let nome = objeto
        .get("name")
        .and_then(Value::as_str)
        .ok_or(ProjectError::Invalid("Nome obrigatorio"))?
        .to_owned();

    if nome.is_empty() || nome.chars().count() > MAX_NAME {
        return Err(ProjectError::Invalid("Nome deve ter de 1 a 200 caracteres"));
    }

    let description = objeto
        .get("description")
        .and_then(Value::as_str)
        .map(str::to_owned);

    let color = objeto
        .get("color")
        .and_then(Value::as_str)
        .unwrap_or(DEFAULT_COLOR)
        .to_owned();

    let deadline = match objeto.get("deadline").filter(|valor| !valor.is_null()) {
        Some(valor) => Some(deadline(valor)?),
        None => None,
    };

    let member_ids = objeto
        .get("memberIds")
        .and_then(Value::as_array)
        .map(|lista| {
            lista
                .iter()
                .filter_map(Value::as_str)
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default();

    Ok(NewProject {
        name: nome,
        description,
        color,
        deadline,
        creator_id: creator_id.to_owned(),
        member_ids,
    })
}

/// Traduz o corpo da edição no comando do domínio, com a regra do
/// `UpdateProjectSchema`.
///
/// # Errors
///
/// Returns [`ProjectError::Invalid`] with the message of the rule that failed.
pub fn project_change(corpo: &Value) -> Result<ProjectChange, ProjectError> {
    let objeto = corpo
        .as_object()
        .ok_or(ProjectError::Invalid("Corpo invalido"))?;

    let mut change = ProjectChange::default();

    if let Some(nome) = objeto.get("name").filter(|valor| !valor.is_null()) {
        let nome = nome
            .as_str()
            .ok_or(ProjectError::Invalid("Nome invalido"))?;

        if nome.is_empty() || nome.chars().count() > MAX_NAME {
            return Err(ProjectError::Invalid("Nome deve ter de 1 a 200 caracteres"));
        }

        change.name = Some(nome.to_owned());
    }

    if let Some(descricao) = objeto.get("description").filter(|valor| !valor.is_null()) {
        change.description = Some(
            descricao
                .as_str()
                .ok_or(ProjectError::Invalid("Descricao invalida"))?
                .to_owned(),
        );
    }

    if let Some(cor) = objeto.get("color").filter(|valor| !valor.is_null()) {
        change.color = Some(
            cor.as_str()
                .ok_or(ProjectError::Invalid("Cor invalida"))?
                .to_owned(),
        );
    }

    if let Some(prazo) = objeto.get("deadline").filter(|valor| !valor.is_null()) {
        change.deadline = Some(deadline(prazo)?);
    }

    if let Some(progresso) = objeto.get("progress").filter(|valor| !valor.is_null()) {
        let progresso = progresso
            .as_i64()
            .ok_or(ProjectError::Invalid("Progresso invalido"))?;

        if !(0..=100).contains(&progresso) {
            return Err(ProjectError::Invalid("Progresso deve ficar entre 0 e 100"));
        }

        change.progress = Some(
            i32::try_from(progresso)
                .map_err(|_erro| ProjectError::Invalid("Progresso deve ficar entre 0 e 100"))?,
        );
    }

    if let Some(estado) = objeto.get("status").filter(|valor| !valor.is_null()) {
        let estado = estado
            .as_str()
            .ok_or(ProjectError::Invalid("Estado invalido"))?;

        change.status =
            Some(ProjectStatus::from_db(estado).ok_or(ProjectError::Invalid("Estado invalido"))?);
    }

    if let Some(rotulo) = objeto.get("statusLabel").filter(|valor| !valor.is_null()) {
        change.status_label = Some(
            rotulo
                .as_str()
                .ok_or(ProjectError::Invalid("Rotulo invalido"))?
                .to_owned(),
        );
    }

    Ok(change)
}

/// A data que o `z.string().datetime()` aceita: ISO-8601 com fuso.
fn deadline(valor: &Value) -> Result<OffsetDateTime, ProjectError> {
    let texto = valor
        .as_str()
        .ok_or(ProjectError::Invalid("Data invalida"))?;

    OffsetDateTime::parse(texto, &time::format_description::well_known::Rfc3339)
        .map_err(|_erro| ProjectError::Invalid("Data invalida"))
}

/// O prazo como o Nest devolve na lista: `12 de jan.`.
///
/// É texto de interface nascendo na API, contra a regra de i18n do CONTRIBUTING.
/// Fica igual ao Nest enquanto o app ler esse campo; a divergência está registrada
/// em `docs/contract-divergences.md`.
#[must_use]
pub fn deadline_label(prazo: OffsetDateTime) -> String {
    const MESES: [&str; 12] = [
        "jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.",
        "dez.",
    ];

    let dia = prazo.day();
    let mes = usize::from(u8::from(prazo.month()));
    let nome = MESES.get(mes.saturating_sub(1)).copied().unwrap_or("");

    format!("{dia} de {nome}")
}

/// As iniciais dos membros, na ordem em que entraram: o `team` do cartão.
#[must_use]
pub fn team(members: &[ProjectMember]) -> Vec<String> {
    members
        .iter()
        .map(|membro| membro.user.initials.clone())
        .collect()
}

/// A data de hoje no formato do banco, para os testes.
#[must_use]
pub fn parse_iso(texto: &str) -> Option<OffsetDateTime> {
    const FORMATO: &[time::format_description::FormatItem<'static>] =
        format_description!("[year]-[month]-[day]T[hour]:[minute]:[second]Z");

    OffsetDateTime::parse(texto, &FORMATO).ok()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use serde_json::json;
    use time::macros::datetime;

    use super::{ProjectError, deadline_label, new_project, project_change};

    #[test]
    fn a_new_project_defaults_the_colour_and_the_owner() {
        let novo = new_project(&json!({ "name": "Novo" }), "u1").unwrap();

        assert_eq!(novo.color, "var(--blue)");
        assert_eq!(novo.creator_id, "u1");
        assert_eq!(novo.member_ids.len(), 0);
        assert!(novo.deadline.is_none());
    }

    #[test]
    fn a_project_without_a_name_is_refused() {
        assert_eq!(
            new_project(&json!({}), "u1"),
            Err(ProjectError::Invalid("Nome obrigatorio"))
        );
    }

    #[test]
    fn the_deadline_is_the_pt_br_label_the_app_reads() {
        assert_eq!(
            deadline_label(datetime!(2027-01-12 12:00 UTC)),
            "12 de jan."
        );
        assert_eq!(deadline_label(datetime!(2026-12-03 12:00 UTC)), "3 de dez.");
    }

    #[test]
    fn an_out_of_range_progress_is_refused() {
        assert_eq!(
            project_change(&json!({ "progress": 101 })),
            Err(ProjectError::Invalid("Progresso deve ficar entre 0 e 100"))
        );
        assert_eq!(
            project_change(&json!({ "progress": 50 })).unwrap().progress,
            Some(50)
        );
    }

    #[test]
    fn an_unknown_status_is_refused() {
        assert_eq!(
            project_change(&json!({ "status": "voando" })),
            Err(ProjectError::Invalid("Estado invalido"))
        );
        assert!(project_change(&json!({ "status": "on_hold" })).is_ok());
    }
}
