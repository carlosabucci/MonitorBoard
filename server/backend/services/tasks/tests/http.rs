#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

//! A rota de ponta a ponta: envelope, corpo de erro, identidade e autorização.

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode};
#[cfg(feature = "contract-test")]
use http_body_util::BodyExt;
use monitorboard_domain::{
    Task, TaskActivity, TaskChartDay, TaskDraft, TaskPage, TaskPriority, TaskQuery, TaskRepository,
    TaskScope, TaskStats, TaskStatus, TaskStoreError, TaskUpdate, TaskUser,
};
use monitorboard_tasks::TasksService;
#[cfg(feature = "contract-test")]
use serde_json::Value;
use time::OffsetDateTime;
use time::macros::datetime;
use tower::ServiceExt;

/// Repository that answers a fixed page and records the scope it was asked for.
struct FakeStore {
    seen: Mutex<Vec<TaskScope>>,
}

impl FakeStore {
    fn new() -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(Vec::new()),
        })
    }

    fn task() -> Task {
        Task {
            id: "t-1".to_owned(),
            title: "Tarefa 1".to_owned(),
            description: None,
            tag: "Geral".to_owned(),
            tag_class: "tag-default".to_owned(),
            status: TaskStatus::Todo,
            priority: TaskPriority::High,
            due_date: Some(datetime!(2026-01-12 18:00 UTC)),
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
}

impl TaskRepository for FakeStore {
    fn list(
        &self,
        query: TaskQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TaskPage, TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().push(query.scope.clone());

        Box::pin(async move {
            Ok(TaskPage {
                tasks: vec![Self::task()],
                total: 1,
            })
        })
    }

    fn stats(
        &self,
        scope: TaskScope,
    ) -> Pin<Box<dyn Future<Output = Result<TaskStats, TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().push(scope);

        Box::pin(async move {
            Ok(TaskStats {
                total: 1,
                pending: 1,
                done: 0,
                urgent: 0,
            })
        })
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
        let found = Some(Self::task());
        Box::pin(async move { Ok(found) })
    }

    fn create(
        &self,
        _id: String,
        _draft: TaskDraft,
        _creator_id: String,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Task, TaskStoreError>> + Send + '_>> {
        let task = Self::task();
        Box::pin(async move { Ok(task) })
    }

    fn update(
        &self,
        _id: String,
        _update: TaskUpdate,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>> {
        let task = Self::task();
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

fn app() -> (Router, Arc<FakeStore>) {
    let store = FakeStore::new();
    let service = TasksService::new(store.clone());

    (monitorboard_tasks::http::router(service), store)
}

#[cfg(feature = "contract-test")]
async fn body(response: axum::response::Response) -> Value {
    let bytes = response.into_body().collect().await.unwrap().to_bytes();

    serde_json::from_slice(&bytes).unwrap()
}

#[cfg(feature = "contract-test")]
fn authorized(uri: &str, user: &str, role: &str) -> Request<Body> {
    Request::builder()
        .uri(uri)
        .header("x-user-id", user)
        .header("x-role", role)
        .body(Body::empty())
        .unwrap()
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn an_admin_gets_the_page_in_the_envelope() {
    let (app, store) = app();

    let response = app
        .oneshot(authorized("/tasks?page=1&limit=20", "u-1", "owner"))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body(response).await;

    assert_eq!(body["success"], Value::Bool(true));
    assert_eq!(body["data"]["data"][0]["title"], Value::from("Tarefa 1"));
    assert_eq!(body["data"]["data"][0]["date"], Value::from("12 de jan."));
    assert_eq!(body["data"]["data"][0]["done"], Value::Bool(false));
    assert_eq!(body["data"]["meta"]["total"], Value::from(1));
    assert_eq!(body["data"]["meta"]["totalPages"], Value::from(1));
    assert_eq!(*store.seen.lock().unwrap(), vec![TaskScope::All]);
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn an_employee_gets_only_their_own_tasks() {
    let (app, store) = app();

    app.oneshot(authorized("/tasks", "u-employee", "employee"))
        .await
        .unwrap();

    assert_eq!(
        *store.seen.lock().unwrap(),
        vec![TaskScope::Mine("u-employee".to_owned())]
    );
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn stats_answers_the_four_numbers() {
    let (app, _store) = app();

    let response = app
        .oneshot(authorized("/tasks/stats", "u-1", "admin"))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body(response).await;

    assert_eq!(body["data"]["total"], Value::from(1));
    assert_eq!(body["data"]["pending"], Value::from(1));
    assert_eq!(body["data"]["done"], Value::from(0));
    assert_eq!(body["data"]["urgent"], Value::from(0));
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn a_request_without_identity_is_a_401() {
    let (app, _store) = app();

    let response = app
        .oneshot(
            Request::builder()
                .uri("/tasks")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    let body = body(response).await;

    assert_eq!(body, serde_json::json!({ "message": "Não autorizado" }));
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn a_page_that_is_not_a_number_answers_the_error_body() {
    let (app, _store) = app();

    let response = app
        .oneshot(authorized("/tasks?page=abc", "u-1", "owner"))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body = body(response).await;

    assert_eq!(
        body,
        serde_json::json!({ "message": "page precisa ser um número inteiro" })
    );
}

#[cfg(not(feature = "contract-test"))]
#[tokio::test]
async fn without_the_contract_test_feature_the_route_answers_401() {
    let (app, store) = app();

    let response = app
        .oneshot(
            Request::builder()
                .uri("/tasks")
                .header("x-user-id", "u-1")
                .header("x-role", "owner")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    assert!(
        store.seen.lock().unwrap().is_empty(),
        "sem identidade a rota nem consulta o repositorio"
    );
}

#[cfg(feature = "contract-test")]
fn sending(method: &str, uri: &str, body: &str) -> Request<Body> {
    Request::builder()
        .method(method)
        .uri(uri)
        .header("x-user-id", "u-1")
        .header("x-role", "owner")
        .header("content-type", "application/json")
        .body(Body::from(body.to_owned()))
        .unwrap()
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn post_creates_the_task_in_the_envelope() {
    let (app, _store) = app();

    let response = app
        .oneshot(sending("POST", "/tasks", r#"{"title":"Revisar contrato"}"#))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::CREATED);
    let body = body(response).await;

    assert_eq!(body["success"], Value::Bool(true));
    assert_eq!(body["data"]["title"], Value::from("Tarefa 1"));
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn post_with_a_body_the_schema_refuses_is_a_400_like_the_nest_api() {
    let (app, _store) = app();

    let response = app
        .oneshot(sending(
            "POST",
            "/tasks",
            r#"{"title":"x","assigneeIds":[]}"#,
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body = body(response).await;

    assert_eq!(
        body,
        serde_json::json!({ "message": "body: Unrecognized key(s) in object: 'assigneeIds'" })
    );
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn patch_with_an_id_that_is_not_a_uuid_is_a_400() {
    let (app, _store) = app();

    let response = app
        .oneshot(sending("PATCH", "/tasks/t-1", r#"{"title":"x"}"#))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let body = body(response).await;

    assert_eq!(
        body["message"],
        Value::from("Validation failed (uuid is expected)")
    );
}

#[cfg(feature = "contract-test")]
#[tokio::test]
async fn delete_answers_the_message_of_the_contract() {
    let (app, _store) = app();

    let response = app
        .oneshot(sending(
            "DELETE",
            "/tasks/3f2504e0-4f89-11d3-9a0c-0305e82c3301",
            "",
        ))
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = body(response).await;

    assert_eq!(body["data"]["message"], Value::from("Tarefa removida"));
}
