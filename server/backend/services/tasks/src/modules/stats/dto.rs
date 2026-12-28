//! Body of the stats route.

use serde::Serialize;

use monitorboard_domain::TaskStats;

/// Answer of `GET /api/v1/tasks/stats`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct TaskStatsResponse {
    /// Tasks visible to the actor.
    pub total: i64,
    /// `todo`, `in_progress` and `review`.
    pub pending: i64,
    /// `done`.
    pub done: i64,
    /// `urgent` and not `done`.
    pub urgent: i64,
}

impl From<TaskStats> for TaskStatsResponse {
    fn from(stats: TaskStats) -> Self {
        Self {
            total: stats.total,
            pending: stats.pending,
            done: stats.done,
            urgent: stats.urgent,
        }
    }
}
