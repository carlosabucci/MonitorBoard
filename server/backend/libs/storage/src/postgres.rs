//! Pool, migrations and the database probe.

use std::future::Future;
use std::pin::Pin;
use std::time::Duration;

use monitorboard_domain::{DatabaseProbe, ProbeState};
use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;

/// Migrations applied on boot, in order, from the repository `migrations/`.
static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("../../migrations");

/// Failure while applying the migrations.
pub type MigrateError = sqlx::migrate::MigrateError;

/// Pool the process uses for the whole run.
#[derive(Clone)]
pub struct Database {
    pool: PgPool,
}

impl Database {
    /// Opens the pool; the connection is checked right away, so a bad URL fails on boot.
    ///
    /// # Errors
    ///
    /// Returns the `sqlx` error when the database cannot be reached.
    pub async fn connect(url: &str) -> Result<Self, sqlx::Error> {
        let pool = PgPoolOptions::new()
            .max_connections(10)
            .acquire_timeout(Duration::from_secs(5))
            .connect(url)
            .await?;

        Ok(Self { pool })
    }

    /// Applies the pending migrations, in order.
    ///
    /// # Errors
    ///
    /// Returns the migration error when one script fails.
    pub async fn migrate(&self) -> Result<(), MigrateError> {
        MIGRATOR.run(&self.pool).await
    }

    /// Pool, for the adapters that need a query.
    #[must_use]
    pub fn pool(&self) -> &PgPool {
        &self.pool
    }
}

impl DatabaseProbe for Database {
    fn check(&self) -> Pin<Box<dyn Future<Output = ProbeState> + Send + '_>> {
        let pool = self.pool.clone();

        Box::pin(async move {
            match sqlx::query("SELECT 1").execute(&pool).await {
                Ok(_) => ProbeState::Up,
                Err(error) => {
                    tracing::warn!(%error, "banco nao respondeu ao health");
                    ProbeState::Down
                }
            }
        })
    }
}
