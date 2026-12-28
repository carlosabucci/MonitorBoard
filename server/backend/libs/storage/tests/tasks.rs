//! Leitura de tarefas contra o Postgres de verdade: SQL, ordem, filtro e recorte.
//!
//! Roda quando `DATABASE_URL` esta definido (é o que o CI faz, com o serviço de
//! Postgres do job); sem ele, o teste se declara pulado em vez de fingir que passou.
//! Cada teste usa a sua própria marca de ids, porque o cargo roda os testes em
//! paralelo no mesmo banco.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use monitorboard_domain::{TaskFilter, TaskQuery, TaskRepository, TaskScope};
use monitorboard_storage::{Database, TaskStore};
use sqlx::PgPool;

/// Dados de um teste: ids com a marca dele, sem brigar com outro teste nem com o seed.
struct Fixture {
    pool: PgPool,
    mark: &'static str,
}

impl Fixture {
    /// Conecta, migra, limpa a marca e cria as linhas do teste.
    async fn new(mark: &'static str) -> Option<Self> {
        let url = std::env::var("DATABASE_URL").ok()?;
        let database = Database::connect(&url)
            .await
            .expect("DATABASE_URL definido mas o banco nao respondeu");
        database.migrate().await.expect("migration falhou");

        let fixture = Self {
            pool: database.pool().clone(),
            mark,
        };
        fixture.cleanup().await;
        fixture.seed().await;

        Some(fixture)
    }

    /// Id com a marca do teste.
    fn id(&self, slug: &str) -> String {
        format!("{}-{slug}", self.mark)
    }

    async fn cleanup(&self) {
        let prefix = format!("{}%", self.mark);
        for statement in [
            r#"DELETE FROM "Task" WHERE "id" LIKE $1"#,
            r#"DELETE FROM "Project" WHERE "id" LIKE $1"#,
            r#"DELETE FROM "User" WHERE "id" LIKE $1"#,
        ] {
            sqlx::query(statement)
                .bind(&prefix)
                .execute(&self.pool)
                .await
                .unwrap();
        }
    }

    async fn seed(&self) {
        sqlx::query(
            r#"INSERT INTO "User" ("id", "name", "initials") VALUES ($1, 'Ana Teste', 'AT'), ($2, 'Bruno Teste', 'BT')"#,
        )
        .bind(self.id("ana"))
        .bind(self.id("bruno"))
        .execute(&self.pool)
        .await
        .unwrap();

        sqlx::query(r#"INSERT INTO "Project" ("id", "name") VALUES ($1, 'Projeto Teste')"#)
            .bind(self.id("proj"))
            .execute(&self.pool)
            .await
            .unwrap();

        // Cinco tarefas da Ana: uma urgente, uma concluída, uma removida e duas comuns
        // (uma delas atribuída ao Bruno, mas criada por ela).
        let rows = [
            ("urgente", "urgent", "todo", false, 1),
            ("concluida", "low", "done", false, 2),
            ("removida", "high", "todo", true, 3),
            ("comum-a", "medium", "in_progress", false, 30),
            ("comum-b", "low", "review", false, 4),
        ];
        for (index, (slug, priority, status, deleted, due_days)) in rows.iter().enumerate() {
            let assignee = if *slug == "comum-b" {
                self.id("bruno")
            } else {
                self.id("ana")
            };

            sqlx::query(
                r#"INSERT INTO "Task"
                    ("id", "title", "tag", "status", "priority", "dueDate", "creatorId",
                     "assigneeId", "projectId", "updatedAt", "deletedAt")
                   VALUES ($1, $2, 'Geral', $3::text::"TaskStatus", $4::text::"TaskPriority",
                     CURRENT_TIMESTAMP + ($5::text || ' days')::interval, $6, $7, $8,
                     CURRENT_TIMESTAMP,
                     CASE WHEN $9 THEN CURRENT_TIMESTAMP ELSE NULL END)"#,
            )
            .bind(self.id(&format!("t{index}")))
            .bind(format!("Tarefa {slug}"))
            .bind(*status)
            .bind(*priority)
            .bind(*due_days)
            .bind(self.id("ana"))
            .bind(assignee)
            .bind(self.id("proj"))
            .bind(*deleted)
            .execute(&self.pool)
            .await
            .unwrap();
        }
    }

    fn store(&self) -> TaskStore {
        TaskStore::new(self.pool.clone())
    }

    fn mine(&self) -> TaskScope {
        TaskScope::Mine(self.id("ana"))
    }

    fn query(scope: TaskScope, filter: TaskFilter, limit: i64, offset: i64) -> TaskQuery {
        TaskQuery {
            scope,
            filter,
            limit,
            offset,
        }
    }
}

#[tokio::test]
async fn lists_only_the_tasks_of_the_user_and_skips_the_removed_ones() {
    let Some(fixture) = Fixture::new("it-list").await else {
        println!("DATABASE_URL ausente: listagem pulada");
        return;
    };

    let page = fixture
        .store()
        .list(Fixture::query(fixture.mine(), TaskFilter::All, 20, 0))
        .await
        .unwrap();

    let titles: Vec<&str> = page.tasks.iter().map(|task| task.title.as_str()).collect();
    assert_eq!(
        page.total, 4,
        "quatro da Ana: a removida nao conta, e a do Bruno ela criou"
    );
    assert_eq!(titles.len(), 4);
    assert!(
        !titles.contains(&"Tarefa removida"),
        "tarefa removida nao aparece: {titles:?}"
    );
    assert_eq!(titles[0], "Tarefa urgente", "priority desc vem primeiro");
}

#[tokio::test]
async fn filters_by_status() {
    let Some(fixture) = Fixture::new("it-filter").await else {
        println!("DATABASE_URL ausente: filtro pulado");
        return;
    };

    let pending = fixture
        .store()
        .list(Fixture::query(fixture.mine(), TaskFilter::Pending, 20, 0))
        .await
        .unwrap();
    let done = fixture
        .store()
        .list(Fixture::query(fixture.mine(), TaskFilter::Done, 20, 0))
        .await
        .unwrap();

    assert_eq!(pending.total, 3);
    assert!(pending.tasks.iter().all(|task| !task.is_done()));
    assert_eq!(done.total, 1);
    assert_eq!(done.tasks[0].title, "Tarefa concluida");
}

#[tokio::test]
async fn paginates_with_the_total_of_the_whole_result() {
    let Some(fixture) = Fixture::new("it-page").await else {
        println!("DATABASE_URL ausente: paginacao pulada");
        return;
    };

    let first = fixture
        .store()
        .list(Fixture::query(fixture.mine(), TaskFilter::All, 2, 0))
        .await
        .unwrap();
    let second = fixture
        .store()
        .list(Fixture::query(fixture.mine(), TaskFilter::All, 2, 2))
        .await
        .unwrap();

    assert_eq!(first.total, 4);
    assert_eq!(first.tasks.len(), 2);
    assert_eq!(second.total, 4);
    assert_eq!(second.tasks.len(), 2);
    assert_ne!(first.tasks[0].id, second.tasks[0].id);
}

#[tokio::test]
async fn counts_the_numbers_of_the_screen() {
    let Some(fixture) = Fixture::new("it-stats").await else {
        println!("DATABASE_URL ausente: estatisticas puladas");
        return;
    };

    let stats = fixture.store().stats(fixture.mine()).await.unwrap();

    assert_eq!(stats.total, 4);
    assert_eq!(stats.pending, 3);
    assert_eq!(stats.done, 1);
    assert_eq!(stats.urgent, 1);
}

#[tokio::test]
async fn the_admin_scope_sees_more_than_the_mine_scope() {
    let Some(fixture) = Fixture::new("it-scope").await else {
        println!("DATABASE_URL ausente: recorte pulado");
        return;
    };

    let admin = fixture
        .store()
        .list(Fixture::query(TaskScope::All, TaskFilter::All, 100, 0))
        .await
        .unwrap();
    let own = fixture
        .store()
        .list(Fixture::query(fixture.mine(), TaskFilter::All, 100, 0))
        .await
        .unwrap();

    assert!(
        admin.total >= own.total,
        "quem ve tudo ve pelo menos o que o outro ve"
    );
}
