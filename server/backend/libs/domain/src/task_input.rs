//! O que entra numa tarefa: os limites do `CreateTask`/`UpdateTask` do Nest e as
//! regras que decidem o estado final, sem conhecer JSON nem banco.
//!
//! O formato do corpo (nomes de campo, chave desconhecida) é assunto da borda; aqui
//! ficam os limites, a sanitização e a decisão de `status`/`completedAt`.

use time::OffsetDateTime;

use crate::task::{TaskPriority, TaskStatus};

/// Caracteres que o app escapa antes de guardar, como o `sanitizeHtml` do Nest.
#[must_use]
pub fn sanitize(raw: &str) -> String {
    let mut clean = String::with_capacity(raw.len());

    for character in raw.chars() {
        match character {
            '<' => clean.push_str("&lt;"),
            '>' => clean.push_str("&gt;"),
            '&' => clean.push_str("&amp;"),
            other => clean.push(other),
        }
    }

    clean
}

/// Limite de caracteres do título.
pub const TITLE_MAX: usize = 500;
/// Limite de caracteres da descrição.
pub const DESCRIPTION_MAX: usize = 4000;
/// Etiqueta que o banco usa quando o corpo não manda uma.
pub const DEFAULT_TAG: &str = "Geral";
/// Classe da etiqueta que o banco usa quando o corpo não manda uma.
pub const DEFAULT_TAG_CLASS: &str = "tag-default";

/// O que o corpo de um `POST /tasks` traz, já sanitizado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskDraft {
    /// Título, obrigatório.
    pub title: String,
    /// Descrição, opcional.
    pub description: Option<String>,
    /// Etiqueta livre.
    pub tag: String,
    /// Classe CSS da etiqueta.
    pub tag_class: String,
    /// Prioridade.
    pub priority: TaskPriority,
    /// Responsável, quando o corpo manda um.
    pub assignee_id: Option<String>,
    /// Projeto, quando o corpo manda um.
    pub project_id: Option<String>,
    /// Prazo, quando o corpo manda um.
    pub due_date: Option<OffsetDateTime>,
}

/// Um campo recusado, com o nome e o motivo.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("{field}: {message}")]
pub struct TaskInputError {
    /// Nome do campo, como o cliente mandou.
    pub field: String,
    /// Motivo, no texto que o contrato usa.
    pub message: String,
}

impl TaskInputError {
    /// Recusa de um campo.
    #[must_use]
    pub fn new(field: &str, message: &str) -> Self {
        Self {
            field: field.to_owned(),
            message: message.to_owned(),
        }
    }
}

impl TaskDraft {
    /// Confere os limites do `CreateTask` do Nest.
    ///
    /// # Errors
    ///
    /// Returns [`TaskInputError`] for a title outside `1..=500`, a description longer
    /// than 4000, or an `assigneeId`/`projectId` that is not a UUID.
    pub fn validate(&self) -> Result<(), TaskInputError> {
        validate_title(&self.title)?;
        validate_description(self.description.as_deref())?;
        validate_uuid("assigneeId", self.assignee_id.as_deref())?;
        validate_uuid("projectId", self.project_id.as_deref())
    }
}

/// O que o corpo de um `PATCH /tasks/:id` traz. Ausente é diferente de vazio.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TaskChanges {
    /// Título novo.
    pub title: Option<String>,
    /// Descrição nova.
    pub description: Option<String>,
    /// Etiqueta nova.
    pub tag: Option<String>,
    /// Classe da etiqueta nova.
    pub tag_class: Option<String>,
    /// Prioridade nova.
    pub priority: Option<TaskPriority>,
    /// Responsável novo.
    pub assignee_id: Option<String>,
    /// Projeto novo.
    pub project_id: Option<String>,
    /// Prazo novo.
    pub due_date: Option<OffsetDateTime>,
    /// Estado mandado direto.
    pub status: Option<TaskStatus>,
    /// Atalho de estado: `true` conclui, `false` reabre o que estava concluído.
    pub done: Option<bool>,
}

impl TaskChanges {
    /// Confere os limites, campo a campo, só nos campos que vieram.
    ///
    /// # Errors
    ///
    /// Returns [`TaskInputError`] for a field outside the limits of the `UpdateTask`.
    pub fn validate(&self) -> Result<(), TaskInputError> {
        if let Some(title) = &self.title {
            validate_title(title)?;
        }
        validate_description(self.description.as_deref())?;
        validate_uuid("assigneeId", self.assignee_id.as_deref())?;
        validate_uuid("projectId", self.project_id.as_deref())
    }

    /// Estado que a atualização aplica, juntando `status` e `done` como o Nest faz.
    ///
    /// `done: true` conclui, qualquer que seja o `status` do corpo; `done: false` com
    /// `status: done` reabre para `todo`. Sem nenhum dos dois, o estado não muda.
    #[must_use]
    pub fn resolve_status(&self) -> Option<TaskStatus> {
        match (self.done, self.status) {
            (Some(true), _) => Some(TaskStatus::Done),
            (Some(false), Some(TaskStatus::Done)) => Some(TaskStatus::Todo),
            (Some(false), _) => self.status,
            (None, status) => status,
        }
    }
}

/// Atualização já resolvida: o que muda, com `status` e `completedAt` decididos.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskUpdate {
    /// Campos que o corpo mandou.
    pub changes: TaskChanges,
    /// Estado que fica depois da atualização, quando muda.
    pub status: Option<TaskStatus>,
    /// O que acontece com o `completedAt`.
    pub completed_at: CompletedAtChange,
}

impl TaskUpdate {
    /// Resolve `done`/`status` e o `completedAt` de uma vez.
    #[must_use]
    pub fn resolve(changes: TaskChanges, now: OffsetDateTime) -> Self {
        let status = changes.resolve_status();
        let completed_at = CompletedAtChange::for_status(status, now);

        Self {
            changes,
            status,
            completed_at,
        }
    }
}

/// O que a atualização faz com o `completedAt`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CompletedAtChange {
    /// Não mexe: nenhum estado novo foi pedido.
    Keep,
    /// Carimba agora: a tarefa passou a `done`.
    Stamp(OffsetDateTime),
    /// Limpa: a tarefa deixou de estar `done`.
    Clear,
}

impl CompletedAtChange {
    /// Regra do Nest: `done` carimba, outro estado limpa, nenhum estado mantém.
    #[must_use]
    pub fn for_status(status: Option<TaskStatus>, now: OffsetDateTime) -> Self {
        match status {
            Some(TaskStatus::Done) => Self::Stamp(now),
            Some(_) => Self::Clear,
            None => Self::Keep,
        }
    }
}

/// Título entre 1 e 500 caracteres.
fn validate_title(title: &str) -> Result<(), TaskInputError> {
    let length = title.chars().count();

    if length == 0 {
        return Err(TaskInputError::new(
            "title",
            "String must contain at least 1 character(s)",
        ));
    }
    if length > TITLE_MAX {
        return Err(TaskInputError::new(
            "title",
            &format!("String must contain at most {TITLE_MAX} character(s)"),
        ));
    }

    Ok(())
}

/// Descrição de até 4000 caracteres, quando existe.
fn validate_description(description: Option<&str>) -> Result<(), TaskInputError> {
    if description.is_some_and(|text| text.chars().count() > DESCRIPTION_MAX) {
        return Err(TaskInputError::new(
            "description",
            &format!("String must contain at most {DESCRIPTION_MAX} character(s)"),
        ));
    }

    Ok(())
}

/// Identificador no formato UUID, quando existe.
fn validate_uuid(field: &str, value: Option<&str>) -> Result<(), TaskInputError> {
    let Some(value) = value else {
        return Ok(());
    };

    if uuid_like(value) {
        Ok(())
    } else {
        Err(TaskInputError::new(field, "Invalid uuid"))
    }
}

/// Formato que o `isUUID` do class-validator aceita: 36 caracteres, com hífens.
#[must_use]
pub fn uuid_like(value: &str) -> bool {
    let bytes = value.as_bytes();

    if bytes.len() != 36 {
        return false;
    }

    bytes.iter().enumerate().all(|(index, byte)| match index {
        8 | 13 | 18 | 23 => *byte == b'-',
        _ => byte.is_ascii_hexdigit(),
    })
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use time::macros::datetime;

    use super::{
        CompletedAtChange, DESCRIPTION_MAX, TITLE_MAX, TaskChanges, TaskDraft, sanitize, uuid_like,
    };
    use crate::task::{TaskPriority, TaskStatus};

    fn draft() -> TaskDraft {
        TaskDraft {
            title: "Revisar contrato".to_owned(),
            description: None,
            tag: "Geral".to_owned(),
            tag_class: "tag-default".to_owned(),
            priority: TaskPriority::Medium,
            assignee_id: None,
            project_id: None,
            due_date: None,
        }
    }

    #[test]
    fn sanitizes_the_three_characters_the_nest_escapes() {
        assert_eq!(
            sanitize("a < b & c > d"),
            "a &lt; b &amp; c &gt; d".to_owned()
        );
        assert_eq!(sanitize("sem nada"), "sem nada");
    }

    #[test]
    fn the_title_has_to_be_one_to_five_hundred_characters() {
        let mut task = draft();
        task.title = String::new();
        assert_eq!(task.validate().unwrap_err().field, "title");

        task.title = "a".repeat(TITLE_MAX);
        assert!(task.validate().is_ok());

        task.title = "a".repeat(TITLE_MAX + 1);
        assert_eq!(task.validate().unwrap_err().field, "title");
    }

    #[test]
    fn the_description_stops_at_four_thousand_characters() {
        let mut task = draft();
        task.description = Some("a".repeat(DESCRIPTION_MAX + 1));
        assert_eq!(task.validate().unwrap_err().field, "description");

        task.description = Some("a".repeat(DESCRIPTION_MAX));
        assert!(task.validate().is_ok());
    }

    #[test]
    fn ids_have_to_look_like_a_uuid() {
        assert!(uuid_like("3f2504e0-4f89-11d3-9a0c-0305e82c3301"));
        assert!(!uuid_like("u-owner"));
        assert!(!uuid_like("3f2504e0-4f89-11d3-9a0c-0305e82c330"));
        assert!(!uuid_like("3f2504e04f8911d39a0c0305e82c3301"));

        let mut task = draft();
        task.assignee_id = Some("u-owner".to_owned());
        assert_eq!(task.validate().unwrap_err().field, "assigneeId");
    }

    #[test]
    fn done_wins_over_status_and_reopens_what_was_done() {
        let done = TaskChanges {
            done: Some(true),
            status: Some(TaskStatus::Cancelled),
            ..TaskChanges::default()
        };
        assert_eq!(done.resolve_status(), Some(TaskStatus::Done));

        let reopen = TaskChanges {
            done: Some(false),
            status: Some(TaskStatus::Done),
            ..TaskChanges::default()
        };
        assert_eq!(reopen.resolve_status(), Some(TaskStatus::Todo));

        let status_only = TaskChanges {
            status: Some(TaskStatus::Review),
            ..TaskChanges::default()
        };
        assert_eq!(status_only.resolve_status(), Some(TaskStatus::Review));

        let nothing = TaskChanges::default();
        assert_eq!(nothing.resolve_status(), None);
    }

    #[test]
    fn completed_at_follows_the_status() {
        let now = datetime!(2026-12-28 20:00 UTC);

        assert_eq!(
            CompletedAtChange::for_status(Some(TaskStatus::Done), now),
            CompletedAtChange::Stamp(now)
        );
        assert_eq!(
            CompletedAtChange::for_status(Some(TaskStatus::Todo), now),
            CompletedAtChange::Clear
        );
        assert_eq!(
            CompletedAtChange::for_status(None, now),
            CompletedAtChange::Keep
        );
    }
}
