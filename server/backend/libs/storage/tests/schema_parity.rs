//! Paridade de esquema entre a migration do Rust e o schema Prisma do `NestJS`.
//!
//! A referencia e `server/nest-api/prisma/schema.prisma`: nomes de tabela, coluna,
//! enum (e a ordem dos valores, que a ordenacao do `priority desc` depende), tipo,
//! nulidade e indices. Roda quando `DATABASE_URL` esta definido; sem ele, o teste
//! se declara pulado em vez de fingir que passou.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use monitorboard_storage::Database;
use sqlx::Row;

/// Uma coluna esperada: nome, tipo e se aceita nulo.
type Column = (&'static str, &'static str, bool);

/// Colunas esperadas por tabela.
const EXPECTED_COLUMNS: &[(&str, &[Column])] = &[
    (
        "User",
        &[
            ("id", "text", false),
            ("name", "text", false),
            ("initials", "text", false),
            ("avatarGradient", "text", false),
        ],
    ),
    ("Project", &[("id", "text", false), ("name", "text", false)]),
    (
        "Announcement",
        &[
            ("id", "text", false),
            ("title", "text", false),
            ("body", "text", false),
            ("tag", "text", false),
            ("tagBg", "text", false),
            ("tagColor", "text", false),
            ("pinned", "boolean", false),
            ("authorId", "text", true),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "Activity",
        &[
            ("id", "text", false),
            ("userId", "text", true),
            ("text", "text", false),
            ("boldParts", "ARRAY", true),
            ("dotColor", "text", false),
            ("entityId", "text", true),
            ("entityType", "text", true),
            ("createdAt", "timestamp without time zone", false),
        ],
    ),
    (
        "Task",
        &[
            ("id", "text", false),
            ("title", "text", false),
            ("description", "text", true),
            ("tag", "text", false),
            ("tagClass", "text", false),
            ("status", "USER-DEFINED", false),
            ("priority", "USER-DEFINED", false),
            ("dueDate", "timestamp without time zone", true),
            ("completedAt", "timestamp without time zone", true),
            ("assigneeId", "text", true),
            ("creatorId", "text", false),
            ("projectId", "text", true),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
            ("deletedAt", "timestamp without time zone", true),
        ],
    ),
];

/// Enums esperados, com os valores na ordem declarada no Prisma.
const EXPECTED_ENUMS: &[(&str, &[&str])] = &[
    (
        "TaskStatus",
        &["todo", "in_progress", "review", "done", "cancelled"],
    ),
    ("TaskPriority", &["low", "medium", "high", "urgent"]),
];

/// Indices esperados, pelo nome que o Prisma gera.
const EXPECTED_INDEXES: &[&str] = &[
    "Activity_userId_idx",
    "Announcement_createdAt_idx",
    "Task_assigneeId_idx",
    "Task_status_idx",
    "Task_priority_idx",
    "Task_status_completedAt_idx",
];

async fn database() -> Option<Database> {
    let url = std::env::var("DATABASE_URL").ok()?;
    let database = Database::connect(&url)
        .await
        .expect("DATABASE_URL definido mas o banco nao respondeu");
    database.migrate().await.expect("migration falhou");
    Some(database)
}

#[tokio::test]
async fn enums_match_the_prisma_schema() {
    let Some(database) = database().await else {
        println!("DATABASE_URL ausente: paridade de enums pulada");
        return;
    };

    for (name, labels) in EXPECTED_ENUMS {
        let rows = sqlx::query(
            "SELECT e.enumlabel FROM pg_type t
             JOIN pg_enum e ON e.enumtypid = t.oid
             WHERE t.typname = $1
             ORDER BY e.enumsortorder",
        )
        .bind(name)
        .fetch_all(database.pool())
        .await
        .expect("consulta de enums falhou");

        let found: Vec<String> = rows.iter().map(|row| row.get::<String, _>(0)).collect();
        assert_eq!(
            &found, labels,
            "enum {name} diverge do Prisma (ordem importa)"
        );
    }
}

#[tokio::test]
async fn tables_and_columns_match_the_prisma_schema() {
    let Some(database) = database().await else {
        println!("DATABASE_URL ausente: paridade de colunas pulada");
        return;
    };

    for (table, columns) in EXPECTED_COLUMNS {
        for (column, data_type, nullable) in *columns {
            let row = sqlx::query(
                "SELECT data_type, is_nullable FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2",
            )
            .bind(table)
            .bind(column)
            .fetch_optional(database.pool())
            .await
            .expect("consulta de colunas falhou");

            let row = row.unwrap_or_else(|| panic!("coluna {table}.{column} nao existe"));
            let found_type: String = row.get(0);
            let found_nullable: String = row.get(1);

            assert_eq!(&found_type, data_type, "tipo de {table}.{column}");
            assert_eq!(
                found_nullable == "YES",
                *nullable,
                "nulidade de {table}.{column}"
            );
        }
    }
}

#[tokio::test]
async fn indexes_match_the_prisma_schema() {
    let Some(database) = database().await else {
        println!("DATABASE_URL ausente: paridade de indices pulada");
        return;
    };

    for index in EXPECTED_INDEXES {
        let row = sqlx::query(
            "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname = $1",
        )
        .bind(index)
        .fetch_optional(database.pool())
        .await
        .expect("consulta de indices falhou");

        assert!(row.is_some(), "indice {index} nao existe");
    }
}
