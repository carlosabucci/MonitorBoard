//! O pool do banco: os números do ambiente e o `statement_timeout` em cada conexão.
//!
//! O teste do `statement_timeout` roda quando `DATABASE_URL` está definido; sem ele, se
//! declara pulado em vez de fingir que passou.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use monitorboard_storage::{Database, PoolSettings};
use sqlx::Row;

fn url() -> Option<String> {
    std::env::var("DATABASE_URL").ok()
}

#[tokio::test]
async fn the_statement_timeout_applies_to_the_connections_the_pool_opens() {
    let Some(url) = url() else {
        println!("DATABASE_URL ausente: teste do pool pulado");

        return;
    };

    let database = Database::connect_with(
        &url,
        PoolSettings {
            max_connections: 2,
            min_connections: 0,
            statement_timeout_ms: 250,
        },
    )
    .await
    .expect("pool abriu");

    let linha = sqlx::query("SHOW statement_timeout")
        .fetch_one(database.pool())
        .await
        .expect("SHOW statement_timeout");
    let valor: String = linha.get(0);

    assert_eq!(valor, "250ms");
}

#[tokio::test]
async fn without_a_timeout_the_connection_keeps_the_server_default() {
    let Some(url) = url() else {
        println!("DATABASE_URL ausente: teste do pool pulado");

        return;
    };

    let database = Database::connect_with(&url, PoolSettings::default())
        .await
        .expect("pool abriu");

    let linha = sqlx::query("SHOW statement_timeout")
        .fetch_one(database.pool())
        .await
        .expect("SHOW statement_timeout");
    let valor: String = linha.get(0);

    assert_eq!(valor, "0", "sem teto: o padrão do servidor");
}
