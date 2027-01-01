#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::http::StatusCode;
use monitorboard_domain::{
    Actor, Task, TaskActivity, TaskChartDay, TaskDraft, TaskPage, TaskPriority, TaskQuery,
    TaskRepository, TaskScope, TaskStats, TaskStatus, TaskStoreError, TaskUpdate, TaskUser,
};
use time::OffsetDateTime;
use time::macros::datetime;

use super::flows::stats;

/// Repository that records the scope it received and answers fixed numbers.
struct FakeStore {
    seen: Mutex<Option<TaskScope>>,
    answer: Result<TaskStats, TaskStoreError>,
}

impl FakeStore {
    fn answering(stats: TaskStats) -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(None),
            answer: Ok(stats),
        })
    }

    fn failing(error: TaskStoreError) -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(None),
            answer: Err(error),
        })
    }
}

/// Tarefa de exemplo para as respostas do repositório falso.
fn task() -> Task {
    Task {
        id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301".to_owned(),
        title: "Tarefa 1".to_owned(),
        description: None,
        tag: "Geral".to_owned(),
        tag_class: "tag-default".to_owned(),
        status: TaskStatus::Todo,
        priority: TaskPriority::Medium,
        due_date: None,
        completed_at: None,
        created_at: datetime!(2026-01-02 12:00 UTC),
        updated_at: datetime!(2026-01-02 12:00 UTC),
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

impl TaskRepository for FakeStore {
    fn list(
        &self,
        _query: TaskQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TaskPage, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            Ok(TaskPage {
                tasks: vec![],
                total: 0,
            })
        })
    }

    fn stats(
        &self,
        scope: TaskScope,
    ) -> Pin<Box<dyn Future<Output = Result<TaskStats, TaskStoreError>> + Send + '_>> {
        *self.seen.lock().unwrap() = Some(scope);
        let answer = self.answer.clone();
        Box::pin(async move { answer })
    }

    fn chart(
        &self,
        _scope: TaskScope,
        _days: i32,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<TaskChartDay>, TaskStoreError>> + Send + '_>> {
        Box::pin(async move { Ok(vec![]) })
    }

    fn find(
        &self,
        _id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>> {
        Box::pin(async move { Ok(None) })
    }

    fn create(
        &self,
        _id: String,
        _draft: TaskDraft,
        _creator_id: String,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Task, TaskStoreError>> + Send + '_>> {
        let task = task();
        Box::pin(async move { Ok(task) })
    }

    fn update(
        &self,
        _id: String,
        _update: TaskUpdate,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>> {
        let task = task();
        Box::pin(async move { Ok(Some(task)) })
    }

    fn soft_delete(
        &self,
        _id: String,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, TaskStoreError>> + Send + '_>> {
        Box::pin(async move { Ok(true) })
    }

    fn log_activity(
        &self,
        _activity: TaskActivity,
    ) -> Pin<Box<dyn Future<Output = Result<(), TaskStoreError>> + Send + '_>> {
        Box::pin(async move { Ok(()) })
    }
}

#[tokio::test]
async fn admin_counts_every_task() {
    let store = FakeStore::answering(TaskStats {
        total: 12,
        pending: 7,
        done: 2,
        urgent: 3,
    });

    let answer = stats(store.as_ref(), &Actor::new("u-1", "manager"))
        .await
        .unwrap();

    assert_eq!(*store.seen.lock().unwrap(), Some(TaskScope::All));
    assert_eq!(answer.total, 12);
    assert_eq!(answer.pending, 7);
    assert_eq!(answer.done, 2);
    assert_eq!(answer.urgent, 3);
}

#[tokio::test]
async fn employee_counts_only_their_own() {
    let store = FakeStore::answering(TaskStats {
        total: 0,
        pending: 0,
        done: 0,
        urgent: 0,
    });

    stats(store.as_ref(), &Actor::new("u-employee", "employee"))
        .await
        .unwrap();

    assert_eq!(
        *store.seen.lock().unwrap(),
        Some(TaskScope::Mine("u-employee".to_owned()))
    );
}

#[tokio::test]
async fn a_repository_failure_is_a_500() {
    let store = FakeStore::failing(TaskStoreError::Corrupt {
        column: "Task.status",
        value: "feito".to_owned(),
    });

    let error = stats(store.as_ref(), &Actor::new("u-1", "owner"))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::INTERNAL_SERVER_ERROR);
}
