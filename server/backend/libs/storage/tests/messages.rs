//! Mensagens contra um Postgres de verdade.
//!
//! O store é o único lugar que conhece o SQL: os dois `JOIN` de pessoa, o `CASE` da
//! estrela, o `senderDeleted`/`deletedAt` do apagar e o `INSERT ... SELECT` que o
//! broadcast usa para notificar todo mundo só aparecem com banco. Roda quando
//! `DATABASE_URL` está definido; sem ele, se declara pulado em vez de fingir que passou.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use monitorboard_domain::{MessageRepository, NewMessage, NewUser, UserRepository};
use monitorboard_storage::{Database, MessageStore, UserStore};
use sqlx::Row;
use time::OffsetDateTime;

/// Teto da caixa, o mesmo que o serviço usa.
const LIMITE: i64 = 100;

/// Cria uma conta ativa e devolve o id.
async fn conta(database: &Database, nome: &str) -> String {
    let users = UserStore::new(database.pool().clone());
    let id = uuid::Uuid::new_v4().to_string();

    users
        .create_user(NewUser {
            id: id.clone(),
            email: format!("{nome}-{}@teste.local", uuid::Uuid::new_v4()),
            name: nome.to_owned(),
            password_hash: "irrelevante".to_owned(),
            initials: nome.chars().take(2).collect(),
            avatar_gradient: "linear-gradient(135deg,#0071e3,#5856d6)".to_owned(),
        })
        .await
        .unwrap();

    id
}

/// A vez de quem mede a contagem de não lidas.
///
/// `unread_count` é por destinatário, mas o broadcast notifica **toda** conta:
/// enquanto o teste do broadcast roda, uma mensagem dele entra na conta do
/// destinatário do outro teste, e a conta sobe entre a leitura e a verificação.
/// Foi assim que `a_direct_message_walks_the_whole_cycle` reprovou o #1006 sem
/// nada de errado no código. Os dois testes se revezam neste cadeado; o resto da
/// suíte continua em paralelo.
fn vez_da_contagem() -> &'static tokio::sync::Mutex<()> {
    static VEZ: std::sync::OnceLock<tokio::sync::Mutex<()>> = std::sync::OnceLock::new();
    VEZ.get_or_init(|| tokio::sync::Mutex::new(()))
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
async fn a_direct_message_walks_the_whole_cycle() {
    let Some(database) = database().await else {
        println!("DATABASE_URL ausente: mensagens puladas");
        return;
    };

    let _minha_vez = vez_da_contagem().lock().await;

    let remetente = conta(&database, "Remetente").await;
    let destinatario = conta(&database, "Destinatario").await;
    let store = MessageStore::new(database.pool().clone());
    let now = OffsetDateTime::now_utc();

    // `unread_count` conta broadcast de outra pessoa como não lido para todo
    // mundo, e os testes desta suíte dividem o mesmo banco rodando em paralelo:
    // um broadcast criado por outro teste aparece aqui. A conta é medida em
    // relação ao que já existia, que é o que este teste quer provar — a
    // mensagem criada entra como não lida, e sai depois do `set_read`.
    let nao_lidas_antes = store.unread_count(&destinatario).await.unwrap();

    let criada = store
        .create(
            NewMessage {
                sender_id: remetente.clone(),
                recipient_id: Some(destinatario.clone()),
                subject: "Reunião".to_owned(),
                body: "Podemos às 15h?".to_owned(),
                is_broadcast: false,
            },
            now,
        )
        .await
        .unwrap();

    // O `JOIN` do remetente traz o recorte do Nest.
    assert_eq!(
        criada.sender.as_ref().map(|quem| quem.name.as_str()),
        Some("Remetente")
    );
    assert_eq!(
        criada.recipient.as_ref().map(|quem| quem.id.as_str()),
        Some(destinatario.as_str())
    );

    let caixa = store.inbox(&destinatario, LIMITE, 0).await.unwrap();
    assert!(
        caixa
            .iter()
            .any(|linha| linha.message.id == criada.message.id)
    );
    assert!(caixa[0].message.read_at.is_none());

    let enviadas = store.sent(&remetente).await.unwrap();
    assert!(
        enviadas
            .iter()
            .any(|linha| linha.message.id == criada.message.id)
    );

    // A conta é global por destinatário e inclui broadcast de qualquer remetente,
    // então aqui ela só pode ser comparada na direção: a mensagem criada soma.
    let com_a_nova = store.unread_count(&destinatario).await.unwrap();
    assert!(
        com_a_nova > nao_lidas_antes,
        "a mensagem criada tinha que contar como não lida: antes {nao_lidas_antes}, depois {com_a_nova}"
    );

    store
        .set_read(&criada.message.id, OffsetDateTime::now_utc())
        .await
        .unwrap();

    // O que prova o ciclo é o estado desta mensagem, não o total: o total divide
    // o banco com os outros testes da suíte, que rodam em paralelo.
    let lida = store.find(&criada.message.id).await.unwrap().unwrap();
    assert!(
        lida.message.read_at.is_some(),
        "marcar como lida não gravou"
    );
    let depois = store.unread_count(&destinatario).await.unwrap();
    assert!(
        depois < com_a_nova,
        "marcar como lida tinha que tirar a mensagem da conta: era {com_a_nova}, ficou {depois}"
    );

    // A estrela alterna.
    store
        .toggle_star(&criada.message.id, OffsetDateTime::now_utc())
        .await
        .unwrap();
    let achada = store.find(&criada.message.id).await.unwrap().unwrap();
    assert!(achada.message.starred_at.is_some());

    store
        .toggle_star(&criada.message.id, OffsetDateTime::now_utc())
        .await
        .unwrap();
    let achada = store.find(&criada.message.id).await.unwrap().unwrap();
    assert!(achada.message.starred_at.is_none());

    store
        .archive(&criada.message.id, OffsetDateTime::now_utc())
        .await
        .unwrap();
    let achada = store.find(&criada.message.id).await.unwrap().unwrap();
    assert!(achada.message.archived_at.is_some());

    // Apagar pelo destinatário tira da caixa dele, não da do remetente.
    store
        .soft_delete(&criada.message.id, false, OffsetDateTime::now_utc())
        .await
        .unwrap();
    let caixa = store.inbox(&destinatario, LIMITE, 0).await.unwrap();
    assert!(
        !caixa
            .iter()
            .any(|linha| linha.message.id == criada.message.id)
    );

    let enviadas = store.sent(&remetente).await.unwrap();
    assert!(
        enviadas
            .iter()
            .any(|linha| linha.message.id == criada.message.id)
    );
}

#[tokio::test]
async fn a_broadcast_reaches_the_inbox_and_notifies_everyone_but_the_sender() {
    let Some(database) = database().await else {
        println!("DATABASE_URL ausente: broadcast pulado");
        return;
    };

    let _minha_vez = vez_da_contagem().lock().await;

    let remetente = conta(&database, "Aviso").await;
    let destinatario = conta(&database, "Colega").await;
    let store = MessageStore::new(database.pool().clone());

    let aviso = store
        .create_broadcast(
            NewMessage {
                sender_id: remetente.clone(),
                recipient_id: None,
                subject: "Expediente".to_owned(),
                body: "A partir de janeiro começa às 9h.".to_owned(),
                is_broadcast: true,
            },
            OffsetDateTime::now_utc(),
        )
        .await
        .unwrap();

    assert!(aviso.message.is_broadcast);
    assert!(aviso.recipient.is_none());

    // Chega na caixa de quem não enviou.
    let caixa = store.inbox(&destinatario, LIMITE, 0).await.unwrap();
    assert!(
        caixa
            .iter()
            .any(|linha| linha.message.id == aviso.message.id)
    );

    // E não volta para a caixa de quem enviou.
    let caixa = store.inbox(&remetente, LIMITE, 0).await.unwrap();
    assert!(
        !caixa
            .iter()
            .any(|linha| linha.message.id == aviso.message.id)
    );

    // O sino de quem recebeu ganhou a notificação do aviso.
    let linha = sqlx::query(
        r#"SELECT "title" FROM "Notification"
           WHERE "userId" = $1 AND "title" = $2 ORDER BY "createdAt" DESC LIMIT 1"#,
    )
    .bind(&destinatario)
    .bind("📢 Expediente")
    .fetch_optional(database.pool())
    .await
    .unwrap();

    assert!(
        linha.is_some(),
        "o broadcast grava a notificação de cada conta ativa"
    );
    assert_eq!(linha.unwrap().get::<String, _>(0), "📢 Expediente");

    // O remetente não recebe o próprio aviso no sino.
    let do_remetente =
        sqlx::query(r#"SELECT count(*) FROM "Notification" WHERE "userId" = $1 AND "title" = $2"#)
            .bind(&remetente)
            .bind("📢 Expediente")
            .fetch_one(database.pool())
            .await
            .unwrap();

    assert_eq!(do_remetente.get::<i64, _>(0), 0);
}
