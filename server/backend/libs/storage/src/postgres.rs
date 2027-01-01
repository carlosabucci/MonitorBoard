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

/// Quantas conexões o pool abre no máximo quando o ambiente não diz.
const MAX_CONNECTIONS: u32 = 10;

/// Teto de tempo de uma consulta quando o ambiente não diz: sem teto.
///
/// O padrão é zero de propósito: `statement_timeout` ligado por acidente corta migration
/// longa e relatório pesado. Quem quiser o teto liga pela variável.
const STATEMENT_TIMEOUT_MS: u64 = 0;

/// Como o pool se comporta: quantas conexões e quanto tempo uma consulta pode durar.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PoolSettings {
    /// Conexões abertas ao mesmo tempo, no máximo.
    pub max_connections: u32,
    /// Conexões que o pool mantém abertas mesmo ociosas.
    pub min_connections: u32,
    /// Teto de tempo de uma consulta, em milissegundos; `0` não põe teto.
    pub statement_timeout_ms: u64,
}

impl Default for PoolSettings {
    fn default() -> Self {
        Self {
            max_connections: MAX_CONNECTIONS,
            min_connections: 0,
            statement_timeout_ms: STATEMENT_TIMEOUT_MS,
        }
    }
}

impl PoolSettings {
    /// Lê `DATABASE_MAX_CONNECTIONS`, `DATABASE_MIN_CONNECTIONS` e
    /// `DATABASE_STATEMENT_TIMEOUT_MS`.
    ///
    /// Valor ausente, que não é inteiro ou fora da faixa cai no padrão: configuração
    /// errada não derruba a subida nem deixa o pool sem teto por acidente. O mínimo é
    /// limitado ao máximo, porque `min > max` faz o `sqlx` recusar a subida.
    #[must_use]
    pub fn do_ambiente(ler: &dyn Fn(&str) -> Option<String>) -> Self {
        let padrao = Self::default();

        let max_connections = ler("DATABASE_MAX_CONNECTIONS")
            .and_then(|bruto| bruto.trim().parse::<u32>().ok())
            .filter(|quantas| *quantas > 0)
            .unwrap_or(padrao.max_connections);

        let min_connections = ler("DATABASE_MIN_CONNECTIONS")
            .and_then(|bruto| bruto.trim().parse::<u32>().ok())
            .unwrap_or(padrao.min_connections)
            .min(max_connections);

        let statement_timeout_ms = ler("DATABASE_STATEMENT_TIMEOUT_MS")
            .and_then(|bruto| bruto.trim().parse::<u64>().ok())
            .unwrap_or(padrao.statement_timeout_ms);

        Self {
            max_connections,
            min_connections,
            statement_timeout_ms,
        }
    }
}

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
        Self::connect_with(url, PoolSettings::default()).await
    }

    /// Opens the pool with the settings the environment asked for.
    ///
    /// O `statement_timeout`, quando ligado, entra no `after_connect`: vale para toda
    /// conexão que o pool abrir depois, inclusive a que roda migration.
    ///
    /// # Errors
    ///
    /// Returns the `sqlx` error when the database cannot be reached or the setting fails.
    pub async fn connect_with(url: &str, settings: PoolSettings) -> Result<Self, sqlx::Error> {
        let timeout = settings.statement_timeout_ms;
        let pool = PgPoolOptions::new()
            .max_connections(settings.max_connections)
            .min_connections(settings.min_connections)
            .acquire_timeout(Duration::from_secs(5))
            .after_connect(move |conn, _meta| {
                Box::pin(async move {
                    if timeout > 0 {
                        // `set_config` aceita parâmetro; `SET` não. O valor é um inteiro
                        // em milissegundos, que é o que o Postgres espera.
                        sqlx::query("SELECT set_config('statement_timeout', $1, false)")
                            .bind(format!("{timeout}ms"))
                            .execute(&mut *conn)
                            .await?;
                    }

                    Ok(())
                })
            })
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

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::PoolSettings;

    fn ler(pares: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
        move |chave| {
            pares
                .iter()
                .find(|(nome, _valor)| *nome == chave)
                .map(|(_nome, valor)| (*valor).to_owned())
        }
    }

    #[test]
    fn without_the_variables_the_defaults_are_the_old_ones() {
        let settings = PoolSettings::do_ambiente(&ler(&[]));

        assert_eq!(settings.max_connections, 10);
        assert_eq!(settings.min_connections, 0);
        assert_eq!(settings.statement_timeout_ms, 0, "sem teto por padrão");
    }

    #[test]
    fn reads_the_three_variables() {
        let settings = PoolSettings::do_ambiente(&ler(&[
            ("DATABASE_MAX_CONNECTIONS", "25"),
            ("DATABASE_MIN_CONNECTIONS", "5"),
            ("DATABASE_STATEMENT_TIMEOUT_MS", "2500"),
        ]));

        assert_eq!(settings.max_connections, 25);
        assert_eq!(settings.min_connections, 5);
        assert_eq!(settings.statement_timeout_ms, 2500);
    }

    #[test]
    fn a_bad_max_falls_back_to_the_default() {
        for valor in ["", "zero", "0", "-3"] {
            let settings = PoolSettings::do_ambiente(&|chave| {
                (chave == "DATABASE_MAX_CONNECTIONS").then(|| valor.to_owned())
            });

            assert_eq!(settings.max_connections, 10, "valor {valor:?}");
        }
    }

    #[test]
    fn a_minimum_above_the_maximum_is_clamped_to_it() {
        let settings = PoolSettings::do_ambiente(&ler(&[
            ("DATABASE_MAX_CONNECTIONS", "5"),
            ("DATABASE_MIN_CONNECTIONS", "9"),
        ]));

        assert_eq!(settings.max_connections, 5);
        assert_eq!(
            settings.min_connections, 5,
            "min > max faria o sqlx recusar a subida"
        );
    }

    #[test]
    fn a_bad_timeout_means_no_ceiling() {
        let settings =
            PoolSettings::do_ambiente(&ler(&[("DATABASE_STATEMENT_TIMEOUT_MS", "meio segundo")]));

        assert_eq!(settings.statement_timeout_ms, 0);
    }
}
