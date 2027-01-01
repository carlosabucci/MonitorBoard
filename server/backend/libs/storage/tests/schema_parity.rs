//! Paridade de esquema entre a migration do Rust e o schema Prisma do `NestJS`.
//!
//! A referencia e `server/nest-api/prisma/schema.prisma`: nomes de tabela, coluna,
//! enum (e a ordem dos valores, que a ordenacao do `priority desc` depende), tipo,
//! nulidade e indices. Roda quando `DATABASE_URL` esta definido; sem ele, o teste
//! se declara pulado em vez de fingir que passou.
//!
//! Cobre as 17 tabelas que as migrations criam, `User` incluido. Antes eram quatro, e "paridade" com
//! quatro de vinte e uma tabelas escondia o buraco: oito servicos liam tabelas que a
//! migration do Rust nunca criava (ver o backfill das `0008` a `0016`). `User` tem a lista completa: a `0001`
//! criou o recorte de tarefas e a `0002` trouxe as 24 colunas de sessao, perfil e conta.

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
            ("email", "text", false),
            ("passwordHash", "text", false),
            ("name", "text", false),
            ("initials", "text", false),
            ("dept", "text", false),
            ("avatarGradient", "text", false),
            ("avatarUrl", "text", true),
            ("roleName", "USER-DEFINED", false),
            ("status", "USER-DEFINED", false),
            ("accountStatus", "USER-DEFINED", false),
            ("failedLoginCount", "integer", false),
            ("lastFailedLoginAt", "timestamp without time zone", true),
            ("failedLoginResetAt", "timestamp without time zone", true),
            ("twoFactorSecret", "text", true),
            ("twoFactorEnabled", "boolean", false),
            ("refreshToken", "text", true),
            ("refreshTokenExp", "timestamp without time zone", true),
            ("passwordResetToken", "text", true),
            ("passwordResetExp", "timestamp without time zone", true),
            ("emailVerifyToken", "text", true),
            ("emailVerified", "boolean", false),
            ("lastLoginAt", "timestamp without time zone", true),
            ("lastLoginIp", "text", true),
            ("preferences", "jsonb", true),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
            ("deletedAt", "timestamp without time zone", true),
        ],
    ),
    (
        "Project",
        &[
            ("id", "text", false),
            ("name", "text", false),
            ("description", "text", true),
            ("progress", "integer", false),
            ("color", "text", false),
            ("status", "USER-DEFINED", false),
            ("statusLabel", "text", false),
            ("deadline", "timestamp without time zone", true),
            ("startDate", "timestamp without time zone", false),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
            ("deletedAt", "timestamp without time zone", true),
        ],
    ),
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
    (
        "CalendarEvent",
        &[
            ("id", "text", false),
            ("title", "character varying", false),
            ("description", "character varying", true),
            ("date", "text", false),
            ("time", "text", true),
            ("endTime", "text", true),
            ("color", "text", false),
            ("type", "USER-DEFINED", false),
            ("creatorId", "text", false),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
            ("deletedAt", "timestamp without time zone", true),
        ],
    ),
    (
        "CalendarEventAttendee",
        &[
            ("id", "text", false),
            ("eventId", "text", false),
            ("userId", "text", false),
        ],
    ),
    (
        "Feedback",
        &[
            ("id", "text", false),
            // O Prisma pede `@db.VarChar(300)` e a 0009 cria VARCHAR(300):
            // aqui a coluna é `character varying`, não `text`.
            ("title", "character varying", false),
            ("description", "text", false),
            ("type", "USER-DEFINED", false),
            ("status", "USER-DEFINED", false),
            ("priority", "text", false),
            ("authorId", "text", false),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
            ("resolvedAt", "timestamp without time zone", true),
        ],
    ),
    (
        "FeedbackAccess",
        &[
            ("id", "text", false),
            ("userId", "text", false),
            ("grantedBy", "text", false),
            ("grantedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "FinanceTransaction",
        &[
            ("id", "text", false),
            ("description", "text", false),
            ("amount", "numeric", false),
            ("type", "USER-DEFINED", false),
            ("category", "text", false),
            ("tag", "text", false),
            ("tagColor", "text", false),
            ("status", "text", true),
            ("date", "timestamp without time zone", false),
            ("createdById", "text", true),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "HiringRole",
        &[
            ("id", "text", false),
            ("title", "text", false),
            ("dept", "text", false),
            ("stage", "USER-DEFINED", false),
            ("candidates", "integer", false),
            ("deadline", "timestamp without time zone", true),
            ("urgency", "text", false),
            ("urgencyColor", "text", false),
            ("open", "boolean", false),
            ("linkVaga", "text", true),
            ("pais", "character varying", true),
            ("regiao", "character varying", true),
            ("tipoContrato", "character varying", true),
            ("modeloTrabalho", "character varying", true),
            ("cidade", "character varying", true),
            ("senioridade", "character varying", true),
            ("requisitos", "ARRAY", false),
            ("remuneracaoMin", "integer", true),
            ("remuneracaoMax", "integer", true),
            ("moeda", "character varying", true),
            ("periodoRemuneracao", "character varying", true),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "Approval",
        &[
            ("id", "text", false),
            ("kind", "USER-DEFINED", false),
            ("absenceId", "text", true),
            ("expenseId", "text", true),
            ("purchaseId", "text", true),
            ("requestedById", "text", false),
            ("decidedById", "text", true),
            ("decision", "USER-DEFINED", false),
            ("reason", "text", true),
            ("decidedAt", "timestamp without time zone", true),
            ("createdAt", "timestamp without time zone", false),
        ],
    ),
    (
        "PersonComment",
        &[
            ("id", "text", false),
            ("subjectId", "text", false),
            ("authorId", "text", false),
            ("body", "text", false),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "Attachment",
        &[
            ("id", "text", false),
            ("ownerId", "text", false),
            ("purpose", "USER-DEFINED", false),
            ("key", "text", false),
            ("filename", "text", false),
            ("contentType", "text", false),
            ("byteSize", "integer", false),
            ("sha256", "text", true),
            ("createdAt", "timestamp without time zone", false),
            ("completedAt", "timestamp without time zone", true),
            ("deletedAt", "timestamp without time zone", true),
        ],
    ),
    (
        "HrNote",
        &[
            ("id", "text", false),
            ("subjectId", "text", false),
            ("authorId", "text", false),
            ("title", "text", false),
            ("body", "text", false),
            ("private", "boolean", false),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "Kudos",
        &[
            ("id", "text", false),
            ("giverId", "text", false),
            ("toId", "text", false),
            ("message", "text", false),
            ("categoria", "USER-DEFINED", true),
            ("createdAt", "timestamp without time zone", false),
        ],
    ),
    (
        "Message",
        &[
            ("id", "text", false),
            ("subject", "text", false),
            ("body", "text", false),
            ("senderId", "text", false),
            ("recipientId", "text", true),
            ("isBroadcast", "boolean", false),
            ("senderDeleted", "boolean", false),
            ("readAt", "timestamp without time zone", true),
            ("starredAt", "timestamp without time zone", true),
            ("archivedAt", "timestamp without time zone", true),
            ("deletedAt", "timestamp without time zone", true),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "Notification",
        &[
            ("id", "text", false),
            ("userId", "text", false),
            ("title", "text", false),
            ("body", "text", false),
            ("type", "USER-DEFINED", false),
            ("isNew", "boolean", false),
            ("icon", "text", false),
            ("iconBg", "text", false),
            ("iconColor", "text", false),
            ("readAt", "timestamp without time zone", true),
            ("link", "text", true),
            ("calendarEventId", "text", true),
            ("createdAt", "timestamp without time zone", false),
        ],
    ),
    (
        "OKR",
        &[
            ("id", "text", false),
            ("title", "text", false),
            ("description", "text", true),
            ("progress", "integer", false),
            ("colorClass", "text", false),
            ("quarter", "text", false),
            ("year", "integer", false),
            ("projectId", "text", true),
            ("scope", "text", true),
            ("createdAt", "timestamp without time zone", false),
            ("updatedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "ProjectMember",
        &[
            ("id", "text", false),
            ("projectId", "text", false),
            ("userId", "text", false),
            ("role", "text", false),
            ("joinedAt", "timestamp without time zone", false),
        ],
    ),
    (
        "PulseSurvey",
        &[
            ("id", "text", false),
            ("week", "integer", false),
            ("year", "integer", false),
            ("satisfaction", "integer", false),
            ("workload", "integer", false),
            ("recognition", "integer", false),
            ("alignment", "integer", false),
            ("responseCount", "integer", false),
            ("totalExpected", "integer", false),
            ("createdAt", "timestamp without time zone", false),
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
    "Activity_createdAt_idx",
    "Activity_userId_idx",
    "Announcement_createdAt_idx",
    "CalendarEventAttendee_eventId_userId_key",
    "CalendarEventAttendee_userId_idx",
    "CalendarEvent_creatorId_idx",
    "CalendarEvent_date_idx",
    "CalendarEvent_deletedAt_date_idx",
    "FeedbackAccess_userId_idx",
    "Feedback_authorId_idx",
    "Feedback_createdAt_idx",
    "Feedback_status_idx",
    "Feedback_type_idx",
    "FinanceTransaction_date_idx",
    "FinanceTransaction_type_idx",
    "Approval_decision_createdAt_idx",
    "Attachment_key_key",
    "PersonComment_subjectId_createdAt_idx",
    "HiringRole_open_createdAt_idx",
    "HrNote_authorId_idx",
    "HrNote_createdAt_idx",
    "HrNote_subjectId_idx",
    "Kudos_createdAt_idx",
    "Kudos_giverId_idx",
    "Kudos_toId_idx",
    "Message_createdAt_idx",
    "Message_isBroadcast_idx",
    "Message_recipientId_createdAt_idx",
    "Message_recipientId_readAt_idx",
    "Message_senderId_idx",
    "Notification_createdAt_idx",
    "Notification_userId_isNew_idx",
    "OKR_projectId_idx",
    "ProjectMember_projectId_userId_key",
    "ProjectMember_userId_idx",
    "PulseSurvey_week_year_key",
    "Task_assigneeId_idx",
    "Task_creatorId_idx",
    "Task_projectId_status_idx",
    "User_accountStatus_idx",
    "User_email_key",
    "User_roleName_idx",
    "Task_priority_idx",
    "Task_status_completedAt_idx",
    "Task_status_idx",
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
