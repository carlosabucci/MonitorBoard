//! Body of the listing route: the query string it reads and the task it answers.

use serde::{Deserialize, Serialize};

/// Query string of `GET /api/v1/tasks`.
///
/// Everything arrives as text so the route decides the error, instead of axum
/// answering with a body the app does not parse.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct ListRequest {
    /// Page asked for, 1-based.
    pub page: Option<String>,
    /// Rows per page asked for.
    pub limit: Option<String>,
    /// `pending`, `done`, or anything else for every task.
    pub filter: Option<String>,
}

/// One task in the answer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskResponse {
    /// Identifier.
    pub id: String,
    /// Title.
    pub title: String,
    /// Description, when there is one.
    pub description: Option<String>,
    /// Free tag.
    pub tag: String,
    /// CSS class of the tag.
    pub tag_class: String,
    /// `todo`, `in_progress`, `review`, `done` or `cancelled`.
    pub status: &'static str,
    /// `low`, `medium`, `high` or `urgent`.
    pub priority: &'static str,
    /// Due date, ISO-8601, or `null`.
    pub due_date: Option<String>,
    /// When it was completed, ISO-8601, or `null`.
    pub completed_at: Option<String>,
    /// Creation, ISO-8601.
    pub created_at: String,
    /// Last change, ISO-8601.
    pub updated_at: String,
    /// Derived: `status == done`.
    pub done: bool,
    /// Label the app shows for the due date, in pt-BR, produced here like the
    /// `NestJS` API does today.
    pub date: String,
    /// Initials of the assignee, `??` when there is none.
    pub assignee_initials: String,
    /// Avatar gradient of the assignee, the default blue when there is none.
    pub assignee_color: String,
    /// Identifier of the assignee.
    pub assignee_id: Option<String>,
    /// Name of the assignee.
    pub assignee_name: Option<String>,
    /// Who created the task.
    pub creator: TaskUserResponse,
    /// Identifier of the creator, repeated at the top level like the contract does.
    pub creator_id: String,
    /// Name of the creator, repeated at the top level like the contract does.
    pub creator_name: String,
    /// Project, when there is one.
    pub project: Option<TaskProjectResponse>,
    /// Identifier of the project.
    pub project_id: Option<String>,
    /// Name of the project.
    pub project_name: Option<String>,
}

/// Person as the task carries it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TaskUserResponse {
    /// Identifier.
    pub id: String,
    /// Name.
    pub name: String,
    /// Initials for the avatar.
    pub initials: String,
}

/// Project as the task carries it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct TaskProjectResponse {
    /// Identifier.
    pub id: String,
    /// Name.
    pub name: String,
}

/// Answer of `DELETE /api/v1/tasks/:id`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct RemovedResponse {
    /// Message the app shows after the removal.
    pub message: &'static str,
}

impl Default for RemovedResponse {
    fn default() -> Self {
        Self::new()
    }
}

impl RemovedResponse {
    /// The one message the contract answers a removal with.
    #[must_use]
    pub const fn new() -> Self {
        Self {
            message: "Tarefa removida",
        }
    }
}
