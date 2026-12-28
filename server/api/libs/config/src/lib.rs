//! Configuration of the process.
//!
//! Every value is read once at boot and validated: a bad environment stops the
//! start with a message naming the variable, instead of failing on the first
//! request that needed it.

use std::env;

/// Origins the Tauri client uses in a production build, always accepted.
const TAURI_ORIGINS: [&str; 3] = [
    "tauri://localhost",
    "https://tauri.localhost",
    "http://tauri.localhost",
];

/// Failure while reading the environment.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ConfigError {
    /// A variable the API cannot start without is missing.
    #[error("variavel de ambiente obrigatoria ausente: {0}")]
    Missing(&'static str),
    /// A variable holds a value the API cannot use.
    #[error("valor invalido em {key}: {value}")]
    Invalid {
        /// Name of the variable.
        key: &'static str,
        /// Value that was read.
        value: String,
    },
}

/// Environment the process is serving.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Environment {
    /// Local development.
    Development,
    /// Automated tests.
    Test,
    /// Production.
    Production,
}

impl Environment {
    /// Reads `APP_ENV`; anything unknown is a configuration error, never a silent default.
    ///
    /// # Errors
    ///
    /// Returns [`ConfigError::Invalid`] when the value is not a known environment.
    pub fn parse(raw: &str) -> Result<Self, ConfigError> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "development" | "dev" => Ok(Self::Development),
            "test" => Ok(Self::Test),
            "production" | "prod" => Ok(Self::Production),
            other => Err(ConfigError::Invalid {
                key: "APP_ENV",
                value: other.to_owned(),
            }),
        }
    }
}

/// Validated configuration of the process.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    /// Environment the process is serving.
    pub environment: Environment,
    /// Address the listener binds to.
    pub host: String,
    /// Port the listener binds to.
    pub port: u16,
    /// Name the API calls itself in logs and e-mails.
    pub app_name: String,
    /// Origins from `ALLOW_SERVERS`, as written in the environment.
    pub allow_servers: Vec<String>,
}

impl Config {
    /// Reads the configuration from the process environment.
    ///
    /// # Errors
    ///
    /// Returns [`ConfigError`] when a variable the API needs is missing or invalid.
    pub fn from_env() -> Result<Self, ConfigError> {
        Self::from_map(|key| env::var(key).ok())
    }

    /// Reads the configuration from any key/value source, which is how tests build it.
    ///
    /// # Errors
    ///
    /// Returns [`ConfigError`] when a variable the API needs is missing or invalid.
    pub fn from_map(read: impl Fn(&str) -> Option<String>) -> Result<Self, ConfigError> {
        let environment =
            Environment::parse(&read("APP_ENV").unwrap_or_else(|| "development".to_owned()))?;

        let host = read("HOST").unwrap_or_else(|| "127.0.0.1".to_owned());

        let port = match read("PORT") {
            Some(raw) => raw
                .trim()
                .parse::<u16>()
                .map_err(|_error| ConfigError::Invalid {
                    key: "PORT",
                    value: raw,
                })?,
            None => 8080,
        };

        let app_name = read("APP_NAME").unwrap_or_else(|| "Inserth API".to_owned());

        let allow_servers = read("ALLOW_SERVERS")
            .map(|raw| {
                raw.split(',')
                    .map(str::trim)
                    .filter(|entry| !entry.is_empty())
                    .map(str::to_owned)
                    .collect()
            })
            .unwrap_or_default();

        Ok(Self {
            environment,
            host,
            port,
            app_name,
            allow_servers,
        })
    }

    /// Origins the browser client may come from, in the same rule the `NestJS` API uses:
    /// an entry without a scheme gets `http` in development and `https` in production.
    #[must_use]
    pub fn allowed_origins(&self) -> Vec<String> {
        let scheme = if self.environment == Environment::Production {
            "https"
        } else {
            "http"
        };

        let mut origins: Vec<String> = self
            .allow_servers
            .iter()
            .map(|entry| {
                if entry.contains("://") {
                    entry.clone()
                } else {
                    format!("{scheme}://{entry}")
                }
            })
            .collect();

        origins.extend(TAURI_ORIGINS.iter().map(|origin| (*origin).to_owned()));
        origins.sort();
        origins.dedup();
        origins
    }
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{Config, ConfigError, Environment};

    fn read(pairs: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
        move |key| {
            pairs
                .iter()
                .find(|(name, _value)| *name == key)
                .map(|(_name, value)| (*value).to_owned())
        }
    }

    #[test]
    fn defaults_are_local_and_plain() {
        let config = Config::from_map(read(&[])).unwrap();
        assert_eq!(config.environment, Environment::Development);
        assert_eq!(config.host, "127.0.0.1");
        assert_eq!(config.port, 8080);
        assert_eq!(config.app_name, "Inserth API");
        assert_eq!(config.allow_servers, Vec::<String>::new());
    }

    #[test]
    fn production_adds_https_to_origins_without_a_scheme() {
        let config = Config::from_map(read(&[
            ("APP_ENV", "production"),
            ("ALLOW_SERVERS", "monitorboard.app, https://outro.example,,"),
        ]))
        .unwrap();

        let origins = config.allowed_origins();
        assert!(origins.contains(&"https://monitorboard.app".to_owned()));
        assert!(origins.contains(&"https://outro.example".to_owned()));
        assert!(origins.contains(&"tauri://localhost".to_owned()));
        assert!(!origins.iter().any(String::is_empty));
    }

    #[test]
    fn development_adds_http_to_origins_without_a_scheme() {
        let config = Config::from_map(read(&[("ALLOW_SERVERS", "localhost:1573")])).unwrap();
        assert_eq!(
            config.allowed_origins().first().map(String::as_str),
            Some("http://localhost:1573")
        );
    }

    #[test]
    fn an_unknown_environment_is_an_error() {
        let error = Config::from_map(read(&[("APP_ENV", "staging")])).unwrap_err();
        assert_eq!(
            error,
            ConfigError::Invalid {
                key: "APP_ENV",
                value: "staging".to_owned()
            }
        );
    }

    #[test]
    fn a_bad_port_is_an_error() {
        let error = Config::from_map(read(&[("PORT", "oitenta")])).unwrap_err();
        assert_eq!(
            error,
            ConfigError::Invalid {
                key: "PORT",
                value: "oitenta".to_owned()
            }
        );
    }
}
