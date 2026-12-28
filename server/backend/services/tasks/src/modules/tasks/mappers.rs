//! Mapper row → response: the `mapTask` of the `NestJS` API, field by field.
//!
//! Two fields are text the API produces instead of passing through: `date` is the
//! pt-BR label of the due date (`"12 de jan."`, `"Sem prazo"`) and the timestamps
//! are ISO-8601 with milliseconds. They stay here because the app already reads
//! them from the API; moving them to the client is its own issue.

use monitorboard_domain::Task;
use monitorboard_http::time::iso8601;
use time::OffsetDateTime;

use super::dto::{TaskProjectResponse, TaskResponse, TaskUserResponse};

/// Initials the app shows when the task has no assignee.
const NO_ASSIGNEE_INITIALS: &str = "??";
/// Avatar colour when the task has no assignee.
const NO_ASSIGNEE_COLOR: &str = "#0071e3";
/// Label the app shows when the task has no due date.
const NO_DUE_DATE: &str = "Sem prazo";

/// Abbreviations `toLocaleDateString('pt-BR', { month: 'short' })` produces, in order.
const MONTHS: [&str; 12] = [
    "jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez.",
];

impl From<&Task> for TaskResponse {
    fn from(task: &Task) -> Self {
        let assignee = task.assignee.as_ref();

        Self {
            id: task.id.clone(),
            title: task.title.clone(),
            description: task.description.clone(),
            tag: task.tag.clone(),
            tag_class: task.tag_class.clone(),
            status: task.status.as_str(),
            priority: task.priority.as_str(),
            due_date: task.due_date.map(iso8601),
            completed_at: task.completed_at.map(iso8601),
            created_at: iso8601(task.created_at),
            updated_at: iso8601(task.updated_at),
            done: task.is_done(),
            date: label(task.due_date),
            assignee_initials: assignee
                .map_or(NO_ASSIGNEE_INITIALS, |user| user.initials.as_str())
                .to_owned(),
            assignee_color: assignee
                .and_then(|user| user.avatar_gradient.as_deref())
                .unwrap_or(NO_ASSIGNEE_COLOR)
                .to_owned(),
            assignee_id: assignee.map(|user| user.id.clone()),
            assignee_name: assignee.map(|user| user.name.clone()),
            creator: TaskUserResponse {
                id: task.creator.id.clone(),
                name: task.creator.name.clone(),
                initials: task.creator.initials.clone(),
            },
            creator_id: task.creator.id.clone(),
            creator_name: task.creator.name.clone(),
            project: task.project.as_ref().map(|project| TaskProjectResponse {
                id: project.id.clone(),
                name: project.name.clone(),
            }),
            project_id: task.project.as_ref().map(|project| project.id.clone()),
            project_name: task.project.as_ref().map(|project| project.name.clone()),
        }
    }
}

/// Due date as the app shows it: `"12 de jan."`, or `"Sem prazo"` when there is none.
fn label(due_date: Option<OffsetDateTime>) -> String {
    let Some(due_date) = due_date else {
        return NO_DUE_DATE.to_owned();
    };

    let month = usize::from(u8::from(due_date.month())) - 1;
    format!("{} de {}", due_date.day(), MONTHS[month])
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use monitorboard_domain::{Task, TaskPriority, TaskStatus, TaskUser};
    use time::macros::datetime;

    use super::{TaskResponse, label};

    fn task() -> Task {
        Task {
            id: "t-1".to_owned(),
            title: "Revisar contrato".to_owned(),
            description: None,
            tag: "Geral".to_owned(),
            tag_class: "tag-default".to_owned(),
            status: TaskStatus::Done,
            priority: TaskPriority::Urgent,
            due_date: Some(datetime!(2026-01-12 18:00 UTC)),
            completed_at: Some(datetime!(2026-01-11 09:30:00.250 UTC)),
            created_at: datetime!(2026-01-02 12:00:00.000 UTC),
            updated_at: datetime!(2026-01-11 09:30:00.250 UTC),
            assignee: None,
            creator: TaskUser {
                id: "u-1".to_owned(),
                name: "Ana Owner".to_owned(),
                initials: "AO".to_owned(),
                avatar_gradient: None,
            },
            project: None,
        }
    }

    #[test]
    fn formats_the_due_date_like_the_nest_api() {
        assert_eq!(label(Some(datetime!(2026-01-12 12:00 UTC))), "12 de jan.");
        assert_eq!(label(Some(datetime!(2026-03-09 12:00 UTC))), "9 de mar.");
        assert_eq!(label(Some(datetime!(2026-12-31 12:00 UTC))), "31 de dez.");
        assert_eq!(label(None), "Sem prazo");
    }

    #[test]
    fn fills_the_assignee_fallbacks_and_the_derived_fields() {
        let response = TaskResponse::from(&task());

        assert_eq!(response.assignee_initials, "??");
        assert_eq!(response.assignee_color, "#0071e3");
        assert_eq!(response.assignee_id, None);
        assert!(response.done);
        assert_eq!(response.status, "done");
        assert_eq!(response.priority, "urgent");
        assert_eq!(response.date, "12 de jan.");
        assert_eq!(
            response.due_date.as_deref(),
            Some("2026-01-12T18:00:00.000Z")
        );
        assert_eq!(
            response.completed_at.as_deref(),
            Some("2026-01-11T09:30:00.250Z")
        );
        assert_eq!(response.created_at, "2026-01-02T12:00:00.000Z");
        assert_eq!(response.creator.initials, "AO");
        assert_eq!(response.creator_id, "u-1");
        assert_eq!(response.project, None);
    }
}
