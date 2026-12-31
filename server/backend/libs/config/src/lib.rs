//! Configuration of the process.
//!
//! Every value is read once at boot and validated: a bad environment stops the
//! start with a message naming the variable, instead of failing on the first
//! request that needed it.

use std::env;
use std::path::PathBuf;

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
    /// The environment would serve plaintext where it cannot.
    #[error("configuracao insegura: {0}")]
    Insecure(&'static str),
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

    /// Name the API answers with on `GET /api/v1`, the same word `NODE_ENV` carries in
    /// the `NestJS` (`production` there, `APP_ENV=production` here).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Development => "development",
            Self::Test => "test",
            Self::Production => "production",
        }
    }
}

/// Where TLS is terminated.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tls {
    /// No TLS at all: only allowed on loopback in development.
    Disabled,
    /// TLS terminates in the proxy in front of the process, which declares it with
    /// `X-Forwarded-Proto: https`. A plain request is redirected, never served.
    Proxy,
}

impl Tls {
    /// Reads `TLS`; anything unknown is a configuration error.
    ///
    /// # Errors
    ///
    /// Returns [`ConfigError::Invalid`] when the value is neither `disabled` nor `proxy`.
    pub fn parse(raw: &str) -> Result<Self, ConfigError> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "disabled" | "off" => Ok(Self::Disabled),
            "proxy" => Ok(Self::Proxy),
            other => Err(ConfigError::Invalid {
                key: "TLS",
                value: other.to_owned(),
            }),
        }
    }
}

/// Lê uma validade no formato do `JwtService` (`15m`, `12h`, `900s`) ou em segundos.
fn parse_ttl(raw: &str) -> Result<u64, ConfigError> {
    let raw = raw.trim();
    let invalido = || ConfigError::Invalid {
        key: "JWT_EXPIRES_IN",
        value: raw.to_owned(),
    };

    let (digits, multiplier) = match raw.chars().last() {
        Some('s' | 'S') => (&raw[..raw.len() - 1], 1),
        Some('m' | 'M') => (&raw[..raw.len() - 1], 60),
        Some('h' | 'H') => (&raw[..raw.len() - 1], 3_600),
        Some('d' | 'D') => (&raw[..raw.len() - 1], 86_400),
        Some(_) => (raw, 1),
        None => return Err(invalido()),
    };

    let amount: u64 = digits.trim().parse().map_err(|_error| invalido())?;
    if amount == 0 {
        return Err(invalido());
    }

    amount.checked_mul(multiplier).ok_or_else(invalido)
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
    /// Where TLS is terminated.
    pub tls: Tls,
    /// Whether the operator explicitly allowed plain HTTP on a non-loopback address.
    pub allow_plaintext: bool,
    /// Whether the process applies the migrations on boot.
    pub migrate: bool,
    /// Segredo do token de acesso, quando definido.
    pub jwt_secret: Option<String>,
    /// Segredo do refresh token, quando definido.
    pub jwt_refresh_secret: Option<String>,
    /// Emissor gravado no token e exigido na volta.
    pub jwt_issuer: String,
    /// Validade do token de acesso, em segundos.
    pub jwt_ttl_seconds: u64,
    /// Segredo que fecha o download do atualizador, quando definido.
    pub updater_secret: Option<String>,
    /// Diretório de onde o atualizador lê o manifesto e os bundles.
    pub updates_dir: PathBuf,
}

/// Menor segredo aceito, o mesmo mínimo da validação de ambiente do Nest.
const MIN_JWT_SECRET_LEN: usize = 32;

/// Validade padrão do token de acesso, a mesma de `JWT_EXPIRES_IN` no Nest.
const DEFAULT_JWT_TTL_SECONDS: u64 = 15 * 60;

/// Emissor padrão, o mesmo `APP_NAME` default do Nest.
const DEFAULT_JWT_ISSUER: &str = "Inserth";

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

        let tls = match read("TLS") {
            Some(raw) => Tls::parse(&raw)?,
            None => Tls::Disabled,
        };

        let allow_plaintext = matches!(
            read("ALLOW_PLAINTEXT").as_deref().map(str::trim),
            Some("1" | "true")
        );

        // O esquema já pode estar aplicado por outro dono (o Prisma, no teste de contrato).
        let migrate = !matches!(
            read("MIGRATE").as_deref().map(str::trim),
            Some("0" | "off" | "false")
        );

        // O segredo é opcional enquanto as rotas de sessão não existem: o teste de
        // contrato sobe o processo sem ele. Quando presente, vale a mesma regra do Nest.
        let jwt_secret = read("JWT_SECRET").map(|raw| raw.trim().to_owned());
        if let Some(secret) = &jwt_secret
            && secret.len() < MIN_JWT_SECRET_LEN
        {
            return Err(ConfigError::Invalid {
                key: "JWT_SECRET",
                value: format!("{} caracteres (minimo {MIN_JWT_SECRET_LEN})", secret.len()),
            });
        }

        let jwt_refresh_secret = read("JWT_REFRESH_SECRET").map(|raw| raw.trim().to_owned());
        if let Some(secret) = &jwt_refresh_secret
            && secret.len() < MIN_JWT_SECRET_LEN
        {
            return Err(ConfigError::Invalid {
                key: "JWT_REFRESH_SECRET",
                value: format!("{} caracteres (minimo {MIN_JWT_SECRET_LEN})", secret.len()),
            });
        }

        // `JWT_ISSUER` existe para o Rust poder divergir sem mexer no `APP_NAME` que o
        // Nest usa em log e e-mail; sem ela, o emissor é o `APP_NAME`, como no Nest.
        let jwt_issuer = read("JWT_ISSUER")
            .or_else(|| read("APP_NAME"))
            .unwrap_or_else(|| DEFAULT_JWT_ISSUER.to_owned());

        let jwt_ttl_seconds = match read("JWT_EXPIRES_IN") {
            Some(raw) => parse_ttl(&raw)?,
            None => DEFAULT_JWT_TTL_SECONDS,
        };

        let updater_secret = read("UPDATER_SECRET").map(|raw| raw.trim().to_owned());
        let updates_dir =
            PathBuf::from(read("UPDATES_DIR").unwrap_or_else(|| "updates".to_owned()));

        let config = Self {
            environment,
            host,
            port,
            app_name,
            allow_servers,
            tls,
            allow_plaintext,
            migrate,
            jwt_secret,
            jwt_refresh_secret,
            jwt_issuer,
            jwt_ttl_seconds,
            updater_secret,
            updates_dir,
        };

        config.validate()?;
        Ok(config)
    }

    /// Refuses a configuration that would serve plaintext where it cannot.
    ///
    /// # Errors
    ///
    /// Returns [`ConfigError::Insecure`] in production without a declared TLS proxy, and in
    /// development on a non-loopback address without `ALLOW_PLAINTEXT=1`.
    pub fn validate(&self) -> Result<(), ConfigError> {
        match self.environment {
            Environment::Production => {
                if self.tls == Tls::Proxy {
                    Ok(())
                } else {
                    Err(ConfigError::Insecure(
                        "producao exige TLS=proxy: termine o TLS no proxy e declare",
                    ))
                }
            }
            Environment::Development | Environment::Test => {
                if self.tls == Tls::Proxy || self.allow_plaintext || is_loopback(&self.host) {
                    Ok(())
                } else {
                    Err(ConfigError::Insecure(
                        "HTTP so em loopback: use HOST=127.0.0.1 ou ALLOW_PLAINTEXT=1",
                    ))
                }
            }
        }
    }

    /// Whether a plain request must be redirected to https.
    #[must_use]
    pub const fn redirects_plaintext(&self) -> bool {
        matches!(self.tls, Tls::Proxy)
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

/// Whether the address is one only this machine can reach.
fn is_loopback(host: &str) -> bool {
    matches!(host.trim(), "127.0.0.1" | "::1" | "localhost")
}

#[cfg(test)]
mod tests {
    #![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

    use super::{Config, ConfigError, Environment, Tls};

    fn read(pairs: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
        move |key| {
            pairs
                .iter()
                .find(|(name, _value)| *name == key)
                .map(|(_name, value)| (*value).to_owned())
        }
    }

    fn read_owned(pairs: Vec<(&'static str, String)>) -> impl Fn(&str) -> Option<String> {
        move |key| {
            pairs
                .iter()
                .find(|(name, _value)| *name == key)
                .map(|(_name, value)| value.clone())
        }
    }

    #[test]
    fn the_token_defaults_are_the_nest_defaults() {
        let config = Config::from_map(read(&[])).unwrap();
        assert_eq!(config.jwt_secret, None);
        assert_eq!(config.jwt_issuer, "Inserth");
        assert_eq!(config.jwt_ttl_seconds, 900);
    }

    #[test]
    fn the_token_issuer_falls_back_to_app_name_like_the_nest() {
        let config = Config::from_map(read(&[("APP_NAME", "MonitorBoard")])).unwrap();
        assert_eq!(config.jwt_issuer, "MonitorBoard");

        let com_emissor_proprio = Config::from_map(read(&[
            ("APP_NAME", "MonitorBoard"),
            ("JWT_ISSUER", "MonitorBoard-API"),
        ]))
        .unwrap();
        assert_eq!(com_emissor_proprio.jwt_issuer, "MonitorBoard-API");
    }

    #[test]
    fn a_short_secret_stops_the_boot() {
        let erro = Config::from_map(read(&[("JWT_SECRET", "curto")])).unwrap_err();
        assert_eq!(
            erro,
            ConfigError::Invalid {
                key: "JWT_SECRET",
                value: "5 caracteres (minimo 32)".to_owned(),
            }
        );

        let segredo = "x".repeat(32);
        let ok = Config::from_map(read_owned(vec![("JWT_SECRET", segredo.clone())])).unwrap();
        assert_eq!(ok.jwt_secret.as_deref(), Some(segredo.as_str()));
    }

    #[test]
    fn the_ttl_accepts_the_nest_shorthand() {
        for (raw, esperado) in [
            ("15m", 900),
            ("900s", 900),
            ("900", 900),
            ("2h", 7_200),
            ("1d", 86_400),
            (" 30m ", 1_800),
        ] {
            let config =
                Config::from_map(read_owned(vec![("JWT_EXPIRES_IN", raw.to_owned())])).unwrap();
            assert_eq!(config.jwt_ttl_seconds, esperado, "{raw}");
        }
    }

    #[test]
    fn a_bad_ttl_stops_the_boot() {
        for raw in ["abc", "0", "", "-5m", "10x"] {
            let erro =
                Config::from_map(read_owned(vec![("JWT_EXPIRES_IN", raw.to_owned())])).unwrap_err();
            assert!(
                matches!(
                    erro,
                    ConfigError::Invalid {
                        key: "JWT_EXPIRES_IN",
                        ..
                    }
                ),
                "{raw}: {erro:?}"
            );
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
            ("TLS", "proxy"),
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
    fn production_refuses_to_boot_without_a_declared_tls_proxy() {
        let error = Config::from_map(read(&[("APP_ENV", "production")])).unwrap_err();

        assert_eq!(
            error,
            ConfigError::Insecure("producao exige TLS=proxy: termine o TLS no proxy e declare")
        );
    }

    #[test]
    fn production_with_a_declared_proxy_redirects_plaintext() {
        let config =
            Config::from_map(read(&[("APP_ENV", "production"), ("TLS", "proxy")])).unwrap();

        assert!(config.redirects_plaintext());
        assert_eq!(config.tls, Tls::Proxy);
    }

    #[test]
    fn development_refuses_plaintext_outside_loopback() {
        let error = Config::from_map(read(&[("HOST", "0.0.0.0")])).unwrap_err();

        assert_eq!(
            error,
            ConfigError::Insecure("HTTP so em loopback: use HOST=127.0.0.1 ou ALLOW_PLAINTEXT=1")
        );
    }

    #[test]
    fn development_accepts_plaintext_when_the_operator_says_so() {
        let config =
            Config::from_map(read(&[("HOST", "0.0.0.0"), ("ALLOW_PLAINTEXT", "1")])).unwrap();

        assert!(config.allow_plaintext);
        assert!(!config.redirects_plaintext());
    }

    #[test]
    fn an_unknown_tls_mode_is_an_error() {
        let error = Config::from_map(read(&[("TLS", "native")])).unwrap_err();

        assert_eq!(
            error,
            ConfigError::Invalid {
                key: "TLS",
                value: "native".to_owned()
            }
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

    #[test]
    fn the_environment_name_is_the_nest_one() {
        assert_eq!(Environment::Development.as_str(), "development");
        assert_eq!(Environment::Test.as_str(), "test");
        assert_eq!(Environment::Production.as_str(), "production");
    }
}
