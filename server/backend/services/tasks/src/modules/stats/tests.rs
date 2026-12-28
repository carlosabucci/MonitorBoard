#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::http::StatusCode;
use monitorboard_domain::{
    Actor, TaskPage, TaskQuery, TaskRepository, TaskScope, TaskStats, TaskStoreError,
};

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
