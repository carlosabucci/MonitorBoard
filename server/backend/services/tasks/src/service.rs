//! Use cases of the service: list the tasks the actor can see, and their numbers.

use std::sync::Arc;

use monitorboard_domain::{Actor, TaskRepository};
use monitorboard_http::error::ApiError;
use monitorboard_http::pagination::Paginated;

use crate::dto::{TaskResponse, TaskStatsResponse};
use crate::modules::stats::flows as stats_flows;
use crate::modules::tasks::dto::ListRequest;
use crate::modules::tasks::flows as task_flows;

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
}
