#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::future::Future;
use std::pin::Pin;
use std::sync::{Arc, Mutex};

use axum::http::StatusCode;
use monitorboard_domain::{
    Actor, Task, TaskActivity, TaskChartDay, TaskDraft, TaskFilter, TaskPage, TaskPriority,
    TaskQuery, TaskRepository, TaskScope, TaskStats, TaskStatus, TaskStoreError, TaskUpdate,
    TaskUser,
};
use serde_json::json;
use time::OffsetDateTime;
use time::macros::datetime;

use super::dto::ListRequest;
use super::flows::{chart, create, list, remove, update};

/// O que o teste quer conferir do que chegou ao repositório.
#[derive(Debug, Clone, Default)]
struct Seen {
    query: Option<TaskQuery>,
    draft: Option<TaskDraft>,
    update: Option<TaskUpdate>,
    removed: Option<String>,
    activities: Vec<TaskActivity>,
    chart: Option<(TaskScope, i32)>,
}

/// Repository that records what it received and answers what the test set up.
struct FakeStore {
    seen: Mutex<Seen>,
    page: Result<TaskPage, TaskStoreError>,
    task: Option<Task>,
    deleted: bool,
    chart_rows: Vec<TaskChartDay>,
}

impl FakeStore {
    fn with(tasks: Vec<Task>, total: i64) -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(Seen::default()),
            page: Ok(TaskPage { tasks, total }),
            task: Some(task()),
            deleted: true,
            chart_rows: Vec::new(),
        })
    }

    fn with_chart(linhas: Vec<TaskChartDay>) -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(Seen::default()),
            page: Ok(TaskPage {
                tasks: vec![],
                total: 0,
            }),
            task: Some(task()),
            deleted: true,
            chart_rows: linhas,
        })
    }

    fn failing(error: &TaskStoreError) -> Arc<Self> {
        Arc::new(Self {
            seen: Mutex::new(Seen::default()),
            page: Err(error.clone()),
            task: None,
            deleted: false,
            chart_rows: Vec::new(),
        })
    }

    fn seen(&self) -> Seen {
        self.seen.lock().unwrap().clone()
    }
}

/// Tarefa de exemplo, criada pela Ana e sem responsável.
fn task() -> Task {
    Task {
        id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301".to_owned(),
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
        query: TaskQuery,
    ) -> Pin<Box<dyn Future<Output = Result<TaskPage, TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().query = Some(query);
        let answer = self.page.clone();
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

    fn chart(
        &self,
        scope: TaskScope,
        days: i32,
    ) -> Pin<Box<dyn Future<Output = Result<Vec<TaskChartDay>, TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().chart = Some((scope, days));
        let linhas = self.chart_rows.clone();
        Box::pin(async move { Ok(linhas) })
    }

    fn find(
        &self,
        _id: &str,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>> {
        let found = self.task.clone();
        Box::pin(async move { Ok(found) })
    }

    fn create(
        &self,
        _id: String,
        draft: TaskDraft,
        _creator_id: String,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Task, TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().draft = Some(draft);
        let created = task();
        Box::pin(async move { Ok(created) })
    }

    fn update(
        &self,
        _id: String,
        update: TaskUpdate,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<Option<Task>, TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().update = Some(update);
        let updated = self.task.clone();
        Box::pin(async move { Ok(updated) })
    }

    fn soft_delete(
        &self,
        id: String,
        _now: OffsetDateTime,
    ) -> Pin<Box<dyn Future<Output = Result<bool, TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().removed = Some(id);
        let deleted = self.deleted;
        Box::pin(async move { Ok(deleted) })
    }

    fn log_activity(
        &self,
        activity: TaskActivity,
    ) -> Pin<Box<dyn Future<Output = Result<(), TaskStoreError>> + Send + '_>> {
        self.seen.lock().unwrap().activities.push(activity);
        Box::pin(async move { Ok(()) })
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

    assert_eq!(store.seen().query.unwrap().scope, TaskScope::All);
    assert_eq!(answer.meta.total, 1);
    assert_eq!(answer.meta.limit, 20);
    assert_eq!(answer.data.len(), 1);
    assert_eq!(answer.data[0].title, "Tarefa 1");
}

#[tokio::test]
async fn employee_asks_only_for_their_own() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-employee", "employee");

    list(store.as_ref(), &actor, request(None, None, None))
        .await
        .unwrap();

    assert_eq!(
        store.seen().query.unwrap().scope,
        TaskScope::Mine("u-employee".to_owned())
    );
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

    let query = store.seen().query.unwrap();
    assert_eq!(query.filter, TaskFilter::Pending);
    assert_eq!(query.limit, 20);
    assert_eq!(query.offset, 20);
    assert_eq!(answer.meta.total_pages, 3);
    assert!(answer.meta.has_next);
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

    let query = store.seen().query.unwrap();
    assert_eq!(query.limit, 100);
    assert_eq!(query.offset, 0);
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
    let store = FakeStore::failing(&TaskStoreError::Unavailable("pool fechado".to_owned()));
    let actor = Actor::new("u-1", "admin");

    let error = list(store.as_ref(), &actor, request(None, None, None))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn create_fills_the_defaults_and_logs_the_activity() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "owner");

    let answer = create(
        store.as_ref(),
        &actor,
        &json!({ "title": "Revisar <contrato>" }),
    )
    .await
    .unwrap();

    let seen = store.seen();
    let draft = seen.draft.unwrap();
    assert_eq!(draft.title, "Revisar <contrato>");
    assert_eq!(draft.tag, "Geral");
    assert_eq!(draft.tag_class, "tag-default");
    assert_eq!(draft.priority, TaskPriority::Medium);
    assert_eq!(seen.activities.len(), 1);
    assert_eq!(
        seen.activities[0].text,
        "{Ana Owner} criou a tarefa {Tarefa 1}"
    );
    assert_eq!(seen.activities[0].bold_parts, ["Ana Owner", "Tarefa 1"]);
    assert_eq!(answer.id, task().id);
}

#[tokio::test]
async fn create_refuses_an_unknown_key_with_a_400_like_the_nest_api() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "owner");

    let error = create(
        store.as_ref(),
        &actor,
        &json!({ "title": "Tarefa", "assigneeIds": ["u-2"] }),
    )
    .await
    .unwrap_err();

    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
    assert!(store.seen().draft.is_none());
}

#[tokio::test]
async fn create_refuses_a_title_that_is_not_a_string() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "owner");

    let error = create(store.as_ref(), &actor, &json!({ "title": 42 }))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn create_refuses_a_title_that_is_only_spaces_like_the_nest_api() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "owner");

    // O `z.string().trim().min(1)` do Nest transforma espaço em vazio e responde 400.
    let error = create(store.as_ref(), &actor, &json!({ "title": "   " }))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
    assert!(store.seen().draft.is_none());
}

#[tokio::test]
async fn create_stores_the_title_without_the_space_around_it() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "owner");

    create(
        store.as_ref(),
        &actor,
        &json!({ "title": "  Revisar contrato  " }),
    )
    .await
    .unwrap();

    assert_eq!(store.seen().draft.unwrap().title, "Revisar contrato");
}

#[tokio::test]
async fn update_refuses_a_title_that_is_only_spaces() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "employee");

    // NBSP conta como espaço para o `trim()` do JS.
    let error = update(
        store.as_ref(),
        &actor,
        &task().id,
        &json!({ "title": "\u{00A0}" }),
    )
    .await
    .unwrap_err();

    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
    assert!(store.seen().update.is_none());
}

#[tokio::test]
async fn update_stores_the_title_without_the_space_around_it() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "employee");

    update(
        store.as_ref(),
        &actor,
        &task().id,
        &json!({ "title": "  Revisar contrato  " }),
    )
    .await
    .unwrap();

    let applied = store.seen().update.unwrap();
    assert_eq!(applied.changes.title.as_deref(), Some("Revisar contrato"));
}

#[tokio::test]
async fn update_by_the_creator_reaches_the_repository() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "employee");

    update(store.as_ref(), &actor, &task().id, &json!({ "done": true }))
        .await
        .unwrap();

    let seen = store.seen();
    let applied = seen.update.unwrap();
    assert_eq!(applied.status, Some(TaskStatus::Done));
    assert!(matches!(
        applied.completed_at,
        monitorboard_domain::CompletedAtChange::Stamp(_)
    ));
}

#[tokio::test]
async fn update_of_someone_elses_task_is_a_403() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-9", "employee");

    let error = update(store.as_ref(), &actor, &task().id, &json!({ "title": "x" }))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::FORBIDDEN);
    assert!(store.seen().update.is_none());
}

#[tokio::test]
async fn update_of_a_task_that_does_not_exist_is_a_404() {
    let store = FakeStore::failing(&TaskStoreError::Unavailable("pool fechado".to_owned()));
    let actor = Actor::new("u-1", "owner");

    let error = update(store.as_ref(), &actor, &task().id, &json!({ "title": "x" }))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_id_that_is_not_a_uuid_is_a_400() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "owner");

    let error = update(store.as_ref(), &actor, "t-1", &json!({ "title": "x" }))
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn chart_defaults_to_seven_days_and_labels_the_weekday() {
    let store = FakeStore::with_chart(vec![
        TaskChartDay {
            date: "2027-01-03".to_owned(),
            created: 2,
            completed: 1,
        },
        TaskChartDay {
            date: "2027-01-04".to_owned(),
            created: 0,
            completed: 3,
        },
    ]);
    let actor = Actor::new("u-1", "owner");

    let serie = chart(store.as_ref(), &actor, None).await.unwrap();

    assert_eq!(serie[0].day, "Dom");
    assert_eq!(serie[1].day, "Seg");
    assert_eq!(serie[0].created, 2);
    assert_eq!(serie[1].completed, 3);
    assert_eq!(store.seen().chart.unwrap().1, 7);
}

#[tokio::test]
async fn chart_caps_the_window_at_thirty_days() {
    let store = FakeStore::with_chart(vec![]);
    let actor = Actor::new("u-1", "owner");

    chart(store.as_ref(), &actor, Some("99")).await.unwrap();

    assert_eq!(store.seen().chart.unwrap().1, 30);
}

#[tokio::test]
async fn chart_refuses_days_that_is_not_an_integer_or_is_below_one() {
    let store = FakeStore::with_chart(vec![]);
    let actor = Actor::new("u-1", "owner");

    let texto = chart(store.as_ref(), &actor, Some("abc"))
        .await
        .unwrap_err();
    assert_eq!(texto.status(), StatusCode::BAD_REQUEST);

    let zero = chart(store.as_ref(), &actor, Some("0")).await.unwrap_err();
    assert_eq!(zero.status(), StatusCode::BAD_REQUEST);
    assert!(store.seen().chart.is_none());
}

#[tokio::test]
async fn remove_by_the_creator_soft_deletes_and_answers_the_message() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-1", "employee");

    let answer = remove(store.as_ref(), &actor, &task().id).await.unwrap();

    assert_eq!(answer.message, "Tarefa removida");
    assert_eq!(store.seen().removed.as_deref(), Some(task().id.as_str()));
}

#[tokio::test]
async fn remove_of_someone_elses_task_is_a_403() {
    let store = FakeStore::with(vec![], 0);
    let actor = Actor::new("u-9", "employee");

    let error = remove(store.as_ref(), &actor, &task().id)
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::FORBIDDEN);
    assert!(store.seen().removed.is_none());
}

#[tokio::test]
async fn a_task_that_disappears_between_the_check_and_the_delete_is_a_404() {
    let store = Arc::new(FakeStore {
        seen: Mutex::new(Seen::default()),
        page: Ok(TaskPage {
            tasks: vec![],
            total: 0,
        }),
        task: Some(task()),
        deleted: false,
        chart_rows: Vec::new(),
    });
    let actor = Actor::new("u-1", "employee");

    let error = remove(store.as_ref(), &actor, &task().id)
        .await
        .unwrap_err();

    assert_eq!(error.status(), StatusCode::NOT_FOUND);
}
