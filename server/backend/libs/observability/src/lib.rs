//! Structured log and request trace.
//!
//! Development gets the human-readable form; production gets one JSON object
//! per line, which is what a log collector can index.

use monitorboard_config::Environment;
use tower_http::classify::{ServerErrorsAsFailures, SharedClassifier};
use tower_http::trace::{DefaultMakeSpan, DefaultOnRequest, DefaultOnResponse, TraceLayer};
use tracing::Level;
use tracing_subscriber::EnvFilter;

/// Filter used when `RUST_LOG` is not set.
const DEFAULT_FILTER: &str = "info,tower_http=info";

/// Installs the global subscriber. A second call is an error, not a panic.
///
/// # Errors
///
/// Returns the error of the subscriber when one is already installed.
pub fn init(environment: Environment) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let filter =
        EnvFilter::try_from_default_env().unwrap_or_else(|_error| EnvFilter::new(DEFAULT_FILTER));

    let builder = tracing_subscriber::fmt().with_env_filter(filter);

    match environment {
        Environment::Production => builder.json().try_init()?,
        Environment::Development | Environment::Test => builder.try_init()?,
    }

    Ok(())
}

/// Logs one line per request, at `INFO`, with method, path, status and latency.
#[must_use]
pub fn trace_layer() -> TraceLayer<
    SharedClassifier<ServerErrorsAsFailures>,
    DefaultMakeSpan,
    DefaultOnRequest,
    DefaultOnResponse,
> {
    TraceLayer::new_for_http()
        .make_span_with(DefaultMakeSpan::new().level(Level::INFO))
        .on_response(DefaultOnResponse::new().level(Level::INFO))
}
