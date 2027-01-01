//! Use cases of the service: list the tasks the actor can see, and their numbers.

use std::sync::Arc;

use monitorboard_domain::{Actor, TaskRepository};
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::Paginated;

use crate::dto::{RemovedResponse, TaskChartResponse, TaskResponse, TaskStatsResponse};
use crate::modules::stats::flows as stats_flows;
use crate::modules::tasks::dto::ListRequest;
use crate::modules::tasks::flows as task_flows;
use serde_json::Value;

/// State and use cases of the service.
#[derive(Clone)]
pub struct TasksService {
    repository: Arc<dyn TaskRepository>,
}

impl TasksService {
    /// Builds the service over the task repository.
    #[must_use]
    pub fn new(repository: Arc<dyn TaskRepository>) -> Self {
        Self { repository }
    }

    /// One page of the tasks the actor can see.
    ///
    /// # Errors
    ///
    /// Returns `400` when `page` or `limit` is not an integer, and `500` when the
    /// repository fails.
    pub async fn list(
        &self,
        actor: &Actor,
        request: ListRequest,
    ) -> Result<Paginated<TaskResponse>, ApiError> {
        task_flows::list(self.repository.as_ref(), actor, request).await
    }

    /// Numbers of the task screen, for the same tasks the listing shows.
    ///
    /// # Errors
    ///
    /// Returns `500` when the repository fails.
    pub async fn stats(&self, actor: &Actor) -> Result<TaskStatsResponse, ApiError> {
        stats_flows::stats(self.repository.as_ref(), actor).await
    }

    /// Daily series of created and completed tasks, for the same tasks the listing shows.
    ///
    /// # Errors
    ///
    /// Returns `400` for a `days` that is not an integer or is below 1, and `500` when
    /// the repository fails.
    pub async fn chart(
        &self,
        actor: &Actor,
        days: Option<&str>,
    ) -> Result<Vec<TaskChartResponse>, ApiError> {
        task_flows::chart(self.repository.as_ref(), actor, days).await
    }

    /// Creates a task for the actor.
    ///
    /// # Errors
    ///
    /// Returns `500` for a body the schema refuses and when the repository fails.
    pub async fn create(&self, actor: &Actor, body: &Value) -> Result<TaskResponse, ApiError> {
        task_flows::create(self.repository.as_ref(), actor, body).await
    }

    /// Applies a partial update to one task the actor can edit.
    ///
    /// # Errors
    ///
    /// Returns `400` for an id that is not a UUID, `404` when the task does not exist,
    /// `403` when the actor cannot edit it, and `500` for a refused body or a
    /// repository failure.
    pub async fn update(
        &self,
        actor: &Actor,
        id: &str,
        body: &Value,
    ) -> Result<TaskResponse, ApiError> {
        task_flows::update(self.repository.as_ref(), actor, id, body).await
    }

    /// Removes one task the actor can remove, as a soft delete.
    ///
    /// # Errors
    ///
    /// Returns `400` for an id that is not a UUID, `404` when the task does not exist,
    /// `403` when the actor cannot remove it, and `500` when the repository fails.
    pub async fn remove(&self, actor: &Actor, id: &str) -> Result<RemovedResponse, ApiError> {
        task_flows::remove(self.repository.as_ref(), actor, id).await
    }
}
