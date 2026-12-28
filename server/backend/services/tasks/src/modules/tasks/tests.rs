#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::http::StatusCode;
use monitorboard_domain::{
    Actor, Task, TaskFilter, TaskPage, TaskPriority, TaskQuery, TaskRepository, TaskScope,
    TaskStats, TaskStatus, TaskStoreError, TaskUser,
};
use time::macros::datetime;

use super::dto::ListRequest;
use super::flows::list;

/// Repository that records the query it received and answers what the test set up.
struct FakeStore {
    seen: Mutex<Option<TaskQuery>>,
    answer: Result<TaskPage, TaskStoreError>,
}

impl FakeStore {
    fn with(tasks: Vec<Task>, total: i64) -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(None),
            answer: Ok(TaskPage { tasks, total }),
        })
    }

    fn failing(error: TaskStoreError) -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(None),
            answer: Err(error),
        })
    }

    fn seen(&self) -> TaskQuery {
        self.seen.lock().unwrap().clone().unwrap()
    }
}

impl TaskRepository for FakeStore {
    fn list(
        &self,
        query: TaskQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TaskPage, TaskStoreError>> + Send + '_>> {
        *self.seen.lock().unwrap() = Some(query);
        let answer = self.answer.clone();
        Box::pin(async move { answer })
    }

    fn stats(
        &self,
        _scope: TaskScope,
    ) -> Pin<Box<dyn Future<Output = Result<TaskStats, TaskStoreError>> + Send + '_>> {
        Box::pin(async move {
            Ok(TaskStats {
                total: 0,
                pending: 0,
                done: 0,
                urgent: 0,
            })
        })
    }
}

fn task() -> Task {
    Task {
        id: "t-1".to_owned(),
        title: "Tarefa 1".to_owned(),
        description: Some("Descrição".to_owned()),
        tag: "Geral".to_owned(),
        tag_class: "tag-default".to_owned(),
        status: TaskStatus::Todo,
        priority: TaskPriority::Medium,
        due_date: None,
        completed_at: None,
        created_at: datetime!(2026-01-02 12:00 UTC),
        updated_at: datetime!(2026-01-02 12:00 UTC),
        assignee: Some(TaskUser {
            id: "u-2".to_owned(),
            name: "Bruno Admin".to_owned(),
            initials: "BA".to_owned(),
            avatar_gradient: Some("linear-gradient(135deg,#0071e3,#5856d6)".to_owned()),
        }),
        creator: TaskUser {
            id: "u-1".to_owned(),
            name: "Ana Owner".to_owned(),
            initials: "AO".to_owned(),
            avatar_gradient: None,
        },
        project: None,
    }
}

fn request(page: Option<&str>, limit: Option<&str>, filter: Option<&str>) -> ListRequest {
    ListRequest {
        page: page.map(str::to_owned),
        limit: limit.map(str::to_owned),
        filter: filter.map(str::to_owned),
    }
}

#[tokio::test]
async fn admin_asks_for_every_task() {
    let store = FakeStore::with(vec![task()], 1);
    let actor = Actor::new("u-1", "owner");

    let answer = list(store.as_ref(), &actor, request(None, None, None))
        .await
        .unwrap();

    assert_eq!(store.seen().scope, TaskScope::All);
    assert_eq!(store.seen().filter, TaskFilter::All);
    assert_eq!(answer.meta.total, 1);
    assert_eq!(answer.meta.limit, 20);
    assert_eq!(answer.data.len(), 1);
    assert_eq!(answer.data[0].title, "Tarefa 1");
    assert_eq!(answer.data[0].assignee_initials, "BA");
}

#[tokio::test]
async fn employee_asks_only_for_their_own() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-employee", "employee");

    list(store.as_ref(), &actor, request(None, None, None))
        .await
        .unwrap();

    assert_eq!(store.seen().scope, TaskScope::Mine("u-employee".to_owned()));
}

#[tokio::test]
async fn the_filter_and_the_page_reach_the_repository() {
    let store = FakeStore::with(vec![], 45);
    let actor = Actor::new("u-1", "admin");

    let answer = list(
        store.as_ref(),
        &actor,
        request(Some("2"), Some("20"), Some("pending")),
    )
    .await
    .unwrap();

    let seen = store.seen();
    assert_eq!(seen.filter, TaskFilter::Pending);
    assert_eq!(seen.limit, 20);
    assert_eq!(seen.offset, 20);
    assert_eq!(answer.meta.total_pages, 3);
    assert!(answer.meta.has_next);
    assert!(answer.meta.has_prev);
}

#[tokio::test]
async fn the_limit_is_clamped_like_the_nest_api() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "admin");

    list(
        store.as_ref(),
        &actor,
        request(Some("0"), Some("500"), None),
    )
    .await
    .unwrap();

    let seen = store.seen();
    assert_eq!(seen.limit, 100);
    assert_eq!(seen.offset, 0);
}

#[tokio::test]
async fn a_page_that_is_not_a_number_is_a_400_with_the_error_body() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "admin");

    let error = list(store.as_ref(), &actor, request(Some("abc"), None, None))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_repository_failure_is_a_500() {
    let store = FakeStore::failing(TaskStoreError::Unavailable("pool fechado".to_owned()));
    let actor = Actor::new("u-1", "admin");

    let error = list(store.as_ref(), &actor, request(None, None, None))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::INTERNAL_SERVER_ERROR);
}
