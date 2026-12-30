//! A camada das famílias de rota (#838), exercitada por HTTP de verdade.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode, header};
use axum::routing::get;
use http_body_util::BodyExt;
use monitorboard_http::ratelimit::{
    Familias, FamiliasDeLimite, Limite, RateLimiter, limitar_por_familia,
};
use tower::ServiceExt;

/// Um app com uma rota barata, uma cara e uma de escrita, com tetos minúsculos.
fn app(escrita: u32) -> Router {
    let familias = Familias {
        leitura: Limite {
            rota: "teste:leitura",
            tentativas: 2,
            janela: std::time::Duration::from_mins(1),
        },
        leitura_cara: Limite {
            rota: "teste:caro",
            tentativas: 1,
            janela: std::time::Duration::from_mins(1),
        },
        escrita: Limite {
            rota: "teste:escrita",
            tentativas: escrita,
            janela: std::time::Duration::from_mins(1),
        },
    };

    Router::new()
        .route(
            "/api/v1/tasks",
            get(|| async { "ok" }).post(|| async { "ok" }),
        )
        .route("/api/v1/reports/overview", get(|| async { "ok" }))
        .route("/api/v1/auth/login", axum::routing::post(|| async { "ok" }))
        .layer(axum::middleware::from_fn_with_state(
            FamiliasDeLimite::new(Arc::new(RateLimiter::new()), familias),
            limitar_por_familia,
        ))
}

async fn chamar(app: Router, metodo: &str, caminho: &str) -> (StatusCode, Option<String>) {
    let response = app
        .oneshot(
            Request::builder()
                .method(metodo)
                .uri(caminho)
                .header("x-forwarded-for", "203.0.113.9")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    let status = response.status();
    let retry = response
        .headers()
        .get(header::RETRY_AFTER)
        .and_then(|valor| valor.to_str().ok())
        .map(str::to_owned);

    let _ = response.into_body().collect().await;

    (status, retry)
}

#[tokio::test]
async fn the_cheap_read_accepts_the_burst_and_refuses_the_next() {
    let app = app(60);

    assert_eq!(
        chamar(app.clone(), "GET", "/api/v1/tasks").await.0,
        StatusCode::OK
    );
    assert_eq!(
        chamar(app.clone(), "GET", "/api/v1/tasks").await.0,
        StatusCode::OK
    );

    let (status, retry) = chamar(app, "GET", "/api/v1/tasks").await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(retry.as_deref(), Some("60"), "Retry-After leva a janela");
}

#[tokio::test]
async fn the_expensive_read_has_its_own_bucket() {
    let app = app(60);

    assert_eq!(
        chamar(app.clone(), "GET", "/api/v1/reports/overview")
            .await
            .0,
        StatusCode::OK
    );
    assert_eq!(
        chamar(app.clone(), "GET", "/api/v1/reports/overview")
            .await
            .0,
        StatusCode::TOO_MANY_REQUESTS
    );
    assert_eq!(
        chamar(app, "GET", "/api/v1/tasks").await.0,
        StatusCode::OK,
        "o balde da leitura cara nao come o da leitura barata"
    );
}

#[tokio::test]
async fn the_auth_routes_are_not_counted_here() {
    let app = app(1);

    assert_eq!(
        chamar(app.clone(), "POST", "/api/v1/auth/login").await.0,
        StatusCode::OK
    );
    assert_eq!(
        chamar(app, "POST", "/api/v1/auth/login").await.0,
        StatusCode::OK,
        "o auth tem os limites proprios"
    );
}
