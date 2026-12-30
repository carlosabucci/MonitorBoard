//! Comunicados contra um Postgres de verdade.
//!
//! O store é o único lugar que conhece o SQL: nome de coluna errado, `UPDATE` que não
//! casa e a atividade que a publicação grava só aparecem com banco. Roda quando
//! `DATABASE_URL` está definido; sem ele, se declara pulado em vez de fingir que passou.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use monitorboard_domain::{
    AnnouncementChange, AnnouncementRepository, NewAnnouncement, NewUser, UserRepository,
};
use monitorboard_storage::{AnnouncementStore, Database, UserStore};
use sqlx::Row;
use time::OffsetDateTime;

/// Um usuário para a chave estrangeira do autor.
async fn autor(database: &Database) -> String {
    let users = UserStore::new(database.pool().clone());
    let email = format!("autor-{}@teste.local", uuid::Uuid::new_v4());

    users
        .create_user(NewUser {
            id: uuid::Uuid::new_v4().to_string(),
            email,
            name: "Autor".to_owned(),
            password_hash: "irrelevante".to_owned(),
            initials: "AU".to_owned(),
            avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
        })
        .await
        .unwrap();

    let row = sqlx::query(r#"SELECT "id" FROM "User" ORDER BY "createdAt" DESC LIMIT 1"#)
        .fetch_one(database.pool())
        .await
        .unwrap();

    row.get::<String, _>(0)
}

async fn database() -> Option<Database> {
    let url = std::env::var("DATABASE_URL").ok()?;
    let database = Database::connect(&url)
        .await
        .expect("DATABASE_URL definido mas o banco nao respondeu");
    database.migrate().await.expect("migration falhou");
    Some(database)
}

#[tokio::test]
async fn the_store_publishes_reads_edits_and_removes_an_announcement() {
    let Some(database) = database().await else {
        println!("DATABASE_URL ausente: comunicados pulados");
        return;
    };

    let author_id = autor(&database).await;
    let store = AnnouncementStore::new(database.pool().clone());
    let now = OffsetDateTime::now_utc();

    let criado = store
        .create(
            NewAnnouncement {
                title: "Novo horário".to_owned(),
                body: "Expediente começa às 9h.".to_owned(),
                tag: "Update".to_owned(),
                tag_bg: "var(--blue-tint)".to_owned(),
                tag_color: "var(--blue)".to_owned(),
                pinned: false,
                author_id: author_id.clone(),
            },
            now,
        )
        .await
        .unwrap();

    assert_eq!(criado.title, "Novo horário");
    assert_eq!(criado.author_id.as_deref(), Some(author_id.as_str()));
    assert_eq!(criado.tag, "Update");

    // A publicação grava a linha de atividade que a tela de atividade lê.
    let atividade = sqlx::query(
        r#"SELECT "text", "boldParts", "dotColor" FROM "Activity" WHERE "userId" = $1
           ORDER BY "createdAt" DESC LIMIT 1"#,
    )
    .bind(&author_id)
    .fetch_one(database.pool())
    .await
    .unwrap();

    assert_eq!(
        atividade.get::<String, _>(0),
        "publicou o comunicado {Novo horário}"
    );
    assert_eq!(
        atividade.get::<Vec<String>, _>(1),
        vec!["Novo horário".to_owned()]
    );
    assert_eq!(atividade.get::<String, _>(2), "var(--orange)");

    let achado = store.find(&criado.id).await.unwrap().unwrap();
    assert_eq!(achado.body, "Expediente começa às 9h.");

    let editado = store
        .update(
            &criado.id,
            AnnouncementChange {
                pinned: Some(true),
                ..AnnouncementChange::default()
            },
            OffsetDateTime::now_utc(),
        )
        .await
        .unwrap();

    assert!(editado.pinned);
    assert_eq!(editado.title, "Novo horário", "campo que não veio não muda");

    let lista = store.list().await.unwrap();
    assert!(lista.iter().any(|linha| linha.id == criado.id));

    store.delete(&criado.id).await.unwrap();
    assert!(store.find(&criado.id).await.unwrap().is_none());
    assert_eq!(
        store.delete(&criado.id).await,
        Err(monitorboard_domain::AnnouncementStoreError::NotFound)
    );
}
